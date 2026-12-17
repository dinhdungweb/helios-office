import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { ObjectStorageService } from "../../common/files/object-storage.service";
import { Workbook } from "exceljs";
import { readSheet } from "../../common/import-export/spreadsheet";
import type { RowIssue } from "../../common/import-export/import-export.types";

const columns = [
  "Loại máy",
  "Tải từ ngày",
  "Mã máy",
  "Tên địa điểm",
  "Mã địa điểm",
  "Tên máy",
  "IP/Domain máy chấm công",
  "Cho phép",
  "Trạng thái",
].map((header, i) => ({
  header,
  key: [
    "machineType",
    "syncFromDate",
    "deviceId",
    "locationName",
    "storeCode",
    "deviceName",
    "ipAddress",
    "allowedPunches",
    "status",
  ][i],
}));
const removal = { action: "attendance_device.import_removed", entityType: "AttendanceDeviceImport" };

// Hiding an import leaves its audit trail, source file and machines intact.
export async function hideDeviceImports(db: PrismaService, user: AuthenticatedUser, ids: string[]) {
  const owner = user.account?.id;
  if (!owner) throw new ForbiddenException();
  if (!ids.length || ids.length > 100 || new Set(ids).size !== ids.length) throw new BadRequestException();
  return db.$transaction(async tx => {
    const available = await tx.importJob.count({
      where: { type: "attendance-devices", createdById: owner, id: { in: ids },
        status: { notIn: ["validating", "committing"] } },
    });
    const hidden = await tx.auditLog.count({
      where: { ...removal, actorAccountId: owner, entityId: { in: ids } },
    });
    if (hidden || available !== ids.length) throw new NotFoundException("Không tìm thấy lần import đã hoàn tất.");
    return tx.auditLog.createMany({ data: ids.map(entityId => ({
      ...removal, actorAccountId: owner, actorId: user.account?.employeeId, entityId,
    })) });
  }, { isolationLevel: "Serializable" });
}

function isUnknownMachineType(issue: RowIssue) {
  return issue.message === "Loại máy không hợp lệ." &&
    (issue.column === "machineType" || issue.column === "syncFromDate");
}

export async function deviceImports(
  db: PrismaService,
  storage: ObjectStorageService,
  user: AuthenticatedUser,
  id?: string,
  errorsOnly = false,
) {
  const owner = user.account?.id;
  if (!owner) throw new ForbiddenException();
  const hidden = await db.auditLog.findMany({
    where: { ...removal, actorAccountId: owner, ...(id ? { entityId: id } : {}) },
    select: { entityId: true },
  });
  if (id && hidden.length) throw new NotFoundException();
  const where = { type: "attendance-devices", createdById: owner,
    ...(hidden.length ? { id: { notIn: hidden.map(h => h.entityId) } } : {}) };
  const select = {
    id: true,
    createdAt: true,
    updatedAt: true,
    totalRows: true,
    validRows: true,
    status: true,
    result: true,
    createdBy: { select: { displayName: true } },
  } as const;
  if (!id)
    return db.importJob.findMany({
      where,
      select,
      orderBy: { createdAt: "desc" },
    });
  const job = await db.importJob.findFirst({
    where: { ...where, id },
    select: {
      ...select,
      errors: true,
      file: {
        select: { ownerId: true, purpose: true, objectKey: true, status: true },
      },
    },
  });
  if (!job || job.file.ownerId !== owner || job.file.purpose !== "import_file")
    throw new NotFoundException();
  const { file, errors, ...summary } = job;
  if (file.status !== "ready" || job.totalRows > 5000)
    throw new BadRequestException("Không thể đọc tệp nguồn.");
  const grouped = new Map<number, RowIssue[]>();
  for (const issue of (errors ?? []) as unknown as RowIssue[])
    grouped.set(issue.row, [...(grouped.get(issue.row) ?? []), issue]);
  const sheet = await readSheet(await storage.get(file.objectKey), columns);
  const fields = columns.filter((c) => c.key in (sheet.rows[0]?.values ?? {}));
  const rows = sheet.rows.map(({ row, values }) => ({
    row,
    issues: (grouped.get(row) ?? []).map(issue => issue.message),
    // Before AT-32 the settings validator attributed unknown types to syncFromDate.
    unrecognizedType: Boolean(values.machineType && grouped.get(row)?.some(isUnknownMachineType)),
    values: Object.fromEntries(
      fields.map(({ key }) => {
        const v = values[key];
        return [
          key,
          v instanceof Date
            ? v.toISOString().slice(0, 10).split("-").reverse().join("/")
            : (v ?? ""),
        ];
      }),
    ),
  }));
  if (errorsOnly) {
    const failed = rows
      .filter((r) => r.issues.length)
      .map(r => ({
        values: r.values,
        issue: (grouped.get(r.row) ?? []).map(issue =>
          r.unrecognizedType && isUnknownMachineType(issue) ? "Loại máy chưa nhập" : issue.message
        ).join("\n"),
      }));
    if (!failed.length) throw new BadRequestException("Không có dòng lỗi.");
    const book = new Workbook();
    const tab = book.addWorksheet("Sheet1");
    tab.addRow([...fields.map(f => f.header), "Lỗi"]);
    tab.getRow(1).eachCell(cell => {
      cell.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF000000" } };
    });
    for (const r of failed) tab.addRow([...fields.map(f => r.values[f.key]), r.issue]);
    return { base64: Buffer.from(await book.xlsx.writeBuffer()).toString("base64") };
  }
  return { ...summary, fields, rows, issues: (grouped.get(1) ?? []).map(issue => issue.message) };
}
