import { BadRequestException } from "@nestjs/common";
import type { OvertimeReason } from "@prisma/client";
import { subtractIntervals } from "../attendance/engine/attendance-engine";
import { addDays, isoWeekday } from "../attendance/engine/zoned-time";
import { dbDate, parseMinute, type Tx } from "./request-day";

export type ReasonBreak = { fromTime: string; toTime: string };
type Row = { date: string; reasonId?: string };

export function reasonWindows(span: { start: number; end: number }, breaks: ReasonBreak[]) {
  const cuts = breaks.flatMap(row => {
    const start = parseMinute(row.fromTime);
    const end = parseMinute(row.toTime);
    if (start === end) throw new BadRequestException("Giờ bắt đầu và kết thúc nghỉ phải khác nhau.");
    return [-1440, 0, 1440].map(offset => ({ start: start + offset, end: end + offset + (end < start ? 1440 : 0) }));
  });
  return subtractIntervals([span], cuts);
}

export async function overtimeReasonChoices(tx: Tx, employeeId: string) {
  const person = await tx.employee.findUnique({ where: { id: employeeId },
    select: { departmentId: true, positionId: true, userAccountId: true } });
  if (!person) return [];
  const reasons = await tx.overtimeReason.findMany({ where: { active: true, archived: false }, orderBy: { name: "asc" } });
  return reasons.filter(reason =>
    (person.userAccountId && reason.accountIds.includes(person.userAccountId)) ||
    ((!reason.departmentIds.length || reason.departmentIds.includes(person.departmentId)) &&
      (!reason.positionIds.length || (person.positionId && reason.positionIds.includes(person.positionId)))));
}

export async function assertReasonLimits(tx: Tx, employeeId: string, rows: Row[], reasons: OvertimeReason[], ignore?: string) {
  const checked = new Set<string>();
  for (const row of rows) {
    if (!row.reasonId) continue;
    const reason = reasons.find(item => item.id === row.reasonId);
    if (!reason) throw new BadRequestException("Lý do làm thêm không còn áp dụng cho nhân sự này.");
    if (!reason.maximum) continue;
    const week = reason.period === "week";
    const from = week ? addDays(row.date, 1 - isoWeekday(row.date)) : row.date.slice(0, 7) + "-01";
    const after = dbDate(from);
    after.setUTCMonth(after.getUTCMonth() + 1);
    const until = week ? addDays(from, 7) : after.toISOString().slice(0, 10);
    const key = reason.id + ":" + from;
    if (checked.has(key)) continue;
    checked.add(key);
    const existing = await tx.request.findMany({
      where: { requesterId: employeeId, type: "overtime", status: { in: ["pending", "approved"] },
        ...(ignore && { id: { not: ignore } }), fromDate: { lt: dbDate(until) }, toDate: { gte: dbDate(from) } },
      select: { payload: true }
    });
    const all = [...rows, ...existing.flatMap(record => {
      const saved = record.payload as Row & { ranges?: Row[] };
      return saved.ranges ?? [saved];
    })];
    if (all.filter(item => item.reasonId === reason.id && item.date >= from && item.date < until).length > reason.maximum) {
      throw new BadRequestException(`Lý do “${reason.name}” chỉ được dùng tối đa ${reason.maximum} lần/${week ? "tuần" : "tháng"}.`);
    }
  }
}
