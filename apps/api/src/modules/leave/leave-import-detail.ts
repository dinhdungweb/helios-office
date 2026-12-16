import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { ObjectStorageService } from "../../common/files/object-storage.service";
import { readSheet } from "../../common/import-export/spreadsheet";
import { INPUT } from "./leave-report-transfer.handler";

const labels: Record<string, string> = {
  code: "Mã NS",
  carryover: "Phép lũy kế",
  annual: "Phép năm",
  seniority: "Phép thâm niên",
  used: "Phép đã sử dụng",
  advance: "Phép ứng",
  date: "Từ ngày",
};

export async function leaveImportDetail(
  db: PrismaService,
  storage: ObjectStorageService,
  user: AuthenticatedUser,
  id: string,
) {
  if (!user.account || !id) throw new NotFoundException();
  const job = await db.importJob.findFirst({
    where: {
      id,
      type: "leave-report",
      ...(user.account.adminRole === "system_admin"
        ? {}
        : { createdById: user.account.id }),
    },
    select: {
      id: true,
      createdById: true,
      createdAt: true,
      updatedAt: true,
      totalRows: true,
      validRows: true,
      status: true,
      createdBy: { select: { displayName: true } },
      errors: true,
      file: {
        select: { ownerId: true, purpose: true, status: true, objectKey: true },
      },
    },
  });
  if (
    !job ||
    job.file.ownerId !== job.createdById ||
    job.file.purpose !== "import_file"
  )
    throw new NotFoundException();
  const { file, errors, createdById, ...summary } = job;
  if (!createdById || file.status !== "ready" || job.totalRows > 5000)
    throw new BadRequestException("Không thể đọc tệp nguồn.");
  const sheet = await readSheet(await storage.get(file.objectKey), INPUT);
  const issues = new Map<number, string[]>();
  if (Array.isArray(errors))
    for (const issue of errors) {
      if (
        !issue ||
        typeof issue !== "object" ||
        Array.isArray(issue) ||
        typeof issue.message !== "string"
      )
        continue;
      const index = Number(issue.row) || 1;
      issues.set(index, [...(issues.get(index) ?? []), issue.message]);
    }
  const fields = Object.entries(labels)
    .filter(
      ([key]) =>
        key === "code" ||
        key === "date" ||
        sheet.rows.some((r) => r.values[key] != null && r.values[key] !== ""),
    )
    .map(([key, label]) => ({ key, label }));
  return {
    ...summary,
    fields,
    issues: issues.get(1) ?? [],
    rows: sheet.rows.map((r) => ({
      row: r.row,
      issues: issues.get(r.row) ?? [],
      cells: fields.map(({ key }) => {
        const v = r.values[key];
        const text =
          v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "");
        return key === "date" && /^\d{4}-\d{2}-\d{2}$/.test(text)
          ? text.split("-").reverse().join("/")
          : text;
      }),
    })),
  };
}
