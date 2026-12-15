import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { ObjectStorageService } from "../../common/files/object-storage.service";
import { readSheet, writeSheet } from "../../common/import-export/spreadsheet";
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
export async function deviceImports(
  db: PrismaService,
  storage: ObjectStorageService,
  user: AuthenticatedUser,
  id?: string,
  errorsOnly = false,
) {
  const owner = user.account?.id;
  if (!owner) throw new ForbiddenException();
  const where = { type: "attendance-devices", createdById: owner };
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
  const grouped = new Map<number, string[]>();
  for (const issue of (errors ?? []) as unknown as RowIssue[])
    grouped.set(issue.row, [...(grouped.get(issue.row) ?? []), issue.message]);
  const sheet = await readSheet(await storage.get(file.objectKey), columns);
  const fields = columns.filter((c) => c.key in (sheet.rows[0]?.values ?? {}));
  const rows = sheet.rows.map(({ row, values }) => ({
    row,
    issues: grouped.get(row) ?? [],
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
      .map((r) => ({ ...r.values, issue: r.issues.join("\n") }));
    if (!failed.length) throw new BadRequestException("Không có dòng lỗi.");
    const body = await writeSheet(
      "Máy chấm công",
      [...fields, { header: "Lỗi", key: "issue" }],
      failed,
    );
    return { base64: body.toString("base64") };
  }
  return { ...summary, fields, rows, issues: grouped.get(1) ?? [] };
}
