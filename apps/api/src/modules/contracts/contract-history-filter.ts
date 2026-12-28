import { BadRequestException } from "@nestjs/common";
import type { Prisma, ExportJobStatus } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";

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

// `everyone` lists the jobs of all accounts; otherwise only the caller's own.
export function contractHistoryFilter(owner: string, query: Record<string, unknown>, type = "contracts", everyone = false) {
  const where: Prisma.ExportJobWhereInput = { type, ...(everyone ? {} : { createdById: owner }) };
  const from = boundary(query.date_from);
  const until = boundary(query.date_to, true);
  if (from && until && from >= until) throw new BadRequestException("Đến ngày phải bằng hoặc sau từ ngày.");
  if (from || until) where.createdAt = { gte: from, lt: until };
  const author = value(query.author);
  if (author && everyone) where.createdById = author;
  else if (author && author !== owner) where.id = { in: [] };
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
export function contractJobTitle(job: { createdAt: Date; rowCount: number | null }, title = "Hợp đồng lao động") {
  const count = job.rowCount == null ? "" : job.rowCount + " bản ghi ";
  return count + title + " ngày " + date.format(job.createdAt) + ".";
}

export async function exportHistory(prisma: PrismaService, { owner, query, page, limit, type, title, everyone }: {
  owner: string; query: Record<string, unknown>; page: number; limit: number; type?: string; title?: string; everyone?: boolean;
}) {
  const { where, term } = contractHistoryFilter(owner, query, type, everyone);
  const orderBy = [{ createdAt: "desc" }, { id: "desc" }] as const;
  // Trial searches the generated title (including local date and row count), not status labels.
  // Match only the caller's minimal metadata, then load at most one page of file details.
  const skip = (page - 1) * limit;
  const matches = term ? (await prisma.exportJob.findMany({
    where, orderBy: [...orderBy], select: { id: true, createdAt: true, rowCount: true }
  })).filter(job => contractJobTitle(job, title).toLowerCase().includes(term)) : null;
  const pageWhere = matches ? { ...where, id: { in: matches.slice(skip, skip + limit).map(j => j.id) } } : where;
  const [total, jobs] = await prisma.$transaction([
    prisma.exportJob.count({ where: matches ? pageWhere : where }),
    prisma.exportJob.findMany({
      where: pageWhere, skip: matches ? 0 : skip, take: limit, orderBy: [...orderBy],
      select: {
        id: true, status: true, rowCount: true, createdAt: true, finishedAt: true,
        createdBy: { select: { displayName: true } },
        file: { select: { status: true, purpose: true, ownerId: true, deletedAt: true } }
      }
    })
  ]);
  const items = jobs.map(({ file, ...job }) => ({
    ...job,
    // Someone else's file still exists even though the caller cannot download it.
    deleted: job.status === "ready" && (file?.status !== "ready" || Boolean(file.deletedAt)),
    available: job.status === "ready" && file?.status === "ready" && !file.deletedAt &&
      file.ownerId === owner && file.purpose === "export_file"
  }));
  return { page, total: matches?.length ?? total, limit, items };
}
