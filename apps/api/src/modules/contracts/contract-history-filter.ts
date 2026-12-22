import { BadRequestException } from "@nestjs/common";
import type { Prisma, ExportJobStatus } from "@prisma/client";

function value(input: unknown) {
  if (input == null) return "";
  if (typeof input !== "string" || input.length > 200) throw new BadRequestException("Điều kiện tìm kiếm không hợp lệ.");
  return input.trim();
}

function boundary(input: unknown, end = false) {
  const day = value(input);
  if (!day) return undefined;
  const date = new Date(day + "T00:00:00Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day) {
    throw new BadRequestException("Ngày tìm kiếm không hợp lệ.");
  }
  // Calendar days in Asia/Ho_Chi_Minh, including the last day in full.
  return new Date(date.getTime() + ((end ? 24 : 0) - 7) * 3600000);
}

export function contractHistoryFilter(owner: string, query: Record<string, unknown>) {
  const where: Prisma.ExportJobWhereInput = { type: "contracts", createdById: owner };
  const from = boundary(query.date_from);
  const until = boundary(query.date_to, true);
  if (from && until && from >= until) throw new BadRequestException("Đến ngày phải bằng hoặc sau từ ngày.");
  if (from || until) where.createdAt = { gte: from, lt: until };
  const author = value(query.author);
  if (author && author !== owner) where.id = { in: [] };
  const status = value(query.status);
  if (status) {
    const statuses = status.split(",").map((s): ExportJobStatus => {
      if (s === "PENDING") return "running";
      if (s === "DONE") return "ready";
      if (s === "ERROR") return "failed";
      throw new BadRequestException("Trạng thái không hợp lệ.");
    });
    where.status = { in: statuses };
  }
  return { where, term: value(query.s).toLowerCase() };
}

const date = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" });
export function contractJobTitle(job: { createdAt: Date; rowCount: number | null }) {
  const count = job.rowCount == null ? "" : job.rowCount + " bản ghi ";
  return count + "Hợp đồng lao động ngày " + date.format(job.createdAt) + ".";
}
