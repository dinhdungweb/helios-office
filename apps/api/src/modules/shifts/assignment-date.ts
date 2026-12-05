import { BadRequestException } from "@nestjs/common";
// Pure validation: the rule resolver is also imported by the calculation module and worker.
export function parseCalendarDate(value: string): Date {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException("Ngày phải có dạng YYYY-MM-DD.");
  const parsed = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0,10) !== value) throw new BadRequestException("Ngày không hợp lệ.");
  return parsed;
}
