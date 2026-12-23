import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { nextAppendixCode } from "./contract-rules";

// Older appendices have just salaryProfileId. Additional IDs are server-owned
// metadata. Never trust the client to supply a link to a salary profile.
export function appendixPeriodIds(row: { salaryProfileId: string | null; changes?: Prisma.JsonValue }) {
  if (!row.salaryProfileId) return [];
  const extra = (row.changes as Prisma.JsonObject | null)?.additionalPeriods;
  return [
    row.salaryProfileId,
    ...(Array.isArray(extra) ? extra.filter((id): id is string => typeof id === "string") : [])
  ];
}

export function availableAppendixCode(parent: string, existing: string[]) {
  const used = new Set(existing);
  let count = existing.length;
  while (used.has(nextAppendixCode(parent, count))) count++;
  return nextAppendixCode(parent, count);
}

export function checkAppendixDates(
  start: string,
  end: string | null,
  from: string,
  to: string | null,
  dates: string[]
) {
  if (!from || from < start || (end && (from > end || (to && to > end))))
    throw new BadRequestException("Phụ lục phải có hiệu lực trong thời hạn hợp đồng.");
  if (to && to < from) throw new BadRequestException("Ngày kết thúc phụ lục phải từ ngày bắt đầu trở đi.");
  if (new Set(dates).size !== dates.length)
    throw new BadRequestException("Các kỳ lương không được trùng ngày áp dụng.");
  const last = to || end;
  if (dates.some((d) => d < from || (last && d > last)))
    throw new BadRequestException("Ngày áp dụng lương phải nằm trong thời hạn phụ lục.");
}

export async function activeParent(tx: Prisma.TransactionClient, id: string, employeeId: string) {
  const row = await tx.contract.findFirst({
    where: { id, employeeId },
    select: { status: true, startDate: true, endDate: true, code: true }
  });
  if (row?.status !== "active")
    throw new ConflictException("Không thể thay đổi phụ lục của hợp đồng đã thanh lý hoặc được thay thế.");
  return row;
}
