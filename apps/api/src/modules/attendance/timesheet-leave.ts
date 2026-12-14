import type { PrismaService } from "../../common/prisma/prisma.service";
import { leaveSnapshot, type Movement } from "../leave/leave-report-math";
import { localDate } from "./engine/zoned-time";

export type TimesheetLeaveReason = { code: string; name: string; paid: boolean; symbol: string };
export type TimesheetLeaveDay = TimesheetLeaveReason & { units: number; windows?: {start:string;end:string}[] };
export type TimesheetLeavePeriod = { opening: number; granted: number; used: number; expired: number; closing: number };
const round = (value: number) => Math.round(value * 100) / 100;
// Display aliases observed in Trial; the stable database/request codes are preserved.
const displaySymbols: Record<string, string> = { annual: "P", sick: "Ô", unpaid: "SIL", maternity: "TS" };
const symbolOf = (code: string) => displaySymbols[code] ?? code.toUpperCase();
const iso = (value: Date) => value.toISOString().slice(0, 10);
const object = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

// Read only: use the exact people already admitted by the timesheet's scope and pagination.
// Active approval adjustments drive the breakdown; drafts/pending/revoked requests never do.
export async function loadTimesheetLeave(prisma: PrismaService, ids: string[], from: string, to: string, timezone: string, annualOnly = false, includePreviousYear = false, withWindows = false) {
  const year = Number(from.slice(0, 4));
  const [types, adjustments, balances] = await Promise.all([
    prisma.leaveType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    prisma.attendanceAdjustment.findMany({
      where: { employeeId: { in: ids }, workDate: { gte: new Date(from), lte: new Date(to) }, type: "leave", revokedAt: null },
      select: { employeeId: true, workDate: true, workUnits: true, paid: true, sourceRequestId: true, ...(withWindows ? {checkIn:true,checkOut:true} : {}) }
    }),
    prisma.leaveBalance.findMany({
      where: { employeeId: { in: ids }, year: annualOnly ? { gte: includePreviousYear ? year - 1 : year, lte: Number(to.slice(0, 4)) } : year, leaveType: { deductsBalance: true, ...(annualOnly ? { code: "annual" } : {}) } },
      include: { transactions: true }
    })
  ]);
  const requestIds = [...new Set([...adjustments.flatMap(a => a.sourceRequestId ? [a.sourceRequestId] : []), ...balances.flatMap(b => b.transactions.flatMap(t => t.requestId ? [t.requestId] : []))])];
  const requests = requestIds.length ? await prisma.request.findMany({
    where: { id: { in: requestIds }, requesterId: { in: ids } },
    select: { id: true, requesterId: true, status: true, payload: true, subType: true, type: true }
  }) : [];
  const requestsById = new Map(requests.map(r => [r.id, r]));
  const reasons = new Map<string, TimesheetLeaveReason>(types.filter(t => t.status === "active").map(t => [t.code, { code: t.code, name: t.name, paid: t.paid, symbol: symbolOf(t.code) }]));
  const byDay = new Map<string, TimesheetLeaveDay[]>();
  for (const adjustment of adjustments) {
    const request = adjustment.sourceRequestId ? requestsById.get(adjustment.sourceRequestId) : null;
    if (adjustment.sourceRequestId && (!request || request.status !== "approved" || request.type !== "leave" || request.requesterId !== adjustment.employeeId)) continue;
    const payload = object(request?.payload);
    const code = typeof payload.leaveTypeCode === "string" && payload.leaveTypeCode ? payload.leaveTypeCode : request?.subType || (adjustment.paid ? "paid" : "unpaid");
    const type = types.find(t => t.code === code);
    const name = typeof payload.leaveTypeName === "string" && payload.leaveTypeName ? payload.leaveTypeName : type?.name ?? (adjustment.paid ? "Nghỉ có lương" : "Nghỉ không lương");
    const units = Number(adjustment.workUnits ?? 0);
    if (!Number.isFinite(units) || units <= 0) continue;
    if (!reasons.has(code)) reasons.set(code, { code, name, paid: adjustment.paid === true, symbol: symbolOf(code) });
    const key = `${adjustment.employeeId}:${iso(adjustment.workDate)}`;
    const day = byDay.get(key) ?? [];
    const existing = day.find(d => d.code === code && d.paid === (adjustment.paid === true));
    if (existing) existing.units = round(existing.units + units);
    else day.push({ code, name, units, paid: adjustment.paid === true, symbol: symbolOf(code) });
    if(withWindows && adjustment.checkIn && adjustment.checkOut && adjustment.checkIn<adjustment.checkOut){
      const value=existing??day[day.length-1];
      (value.windows??=[]).push({start:adjustment.checkIn.toISOString(),end:adjustment.checkOut.toISOString()});
    }
    byDay.set(key, day);
  }
  const movementsByEmployee = new Map<string, Movement[]>();
  for (const balance of balances) {
    const balanceYear = balance.year ?? year;
    const balanceKey = balance.employeeId + ":" + balanceYear;
    const movements = movementsByEmployee.get(balanceKey) ?? [];
    const sums: Record<string, number> = {};
    for (const transaction of balance.transactions) {
      const amount = Number(transaction.amount);
      sums[transaction.field] = (sums[transaction.field] ?? 0) + amount;
      const request = transaction.requestId ? requestsById.get(transaction.requestId) : null;
      const payload = object(request?.requesterId === balance.employeeId ? request.payload : null);
      const days = Array.isArray(payload.days) ? payload.days.map(object).filter(d => typeof d.date === "string" && d.date.startsWith(`${balanceYear}-`) && typeof d.units === "number" && Number.isFinite(d.units) && d.units > 0) : [];
      if (transaction.field === "used" && days.length) {
        const total = days.reduce((sum, d) => sum + (d.units as number), 0);
        for (const day of days) movements.push({ field: transaction.field, amount: amount * (day.units as number) / total, date: day.date as string, category: transaction.category });
        continue;
      }
      const accrual = /^accrual:(\d{4}-\d{2})/.exec(transaction.sourceKey ?? "")?.[1];
      const date = transaction.effectiveDate ? iso(transaction.effectiveDate) : accrual ? `${accrual}-01` : transaction.kind === "carry_over" ? `${balanceYear}-01-01` : transaction.kind === "expire" && balance.carryOverExpiresAt ? iso(new Date(balance.carryOverExpiresAt.getTime() + 86400000)) : localDate(transaction.createdAt.getTime(), timezone);
      movements.push({ field: transaction.field, amount, date, category: transaction.category });
    }
    // Preserve genuine opening balances imported before ledger tracking was introduced.
    for (const field of ["entitled", "carriedOver", "adjusted", "used", "pending", "expired"] as const) {
      const difference = Number(balance[field]) - (sums[field] ?? 0);
      if (Math.abs(difference) > 0.001) movements.push({ field, amount: difference, date: `${balanceYear}-01-01` });
    }
    movementsByEmployee.set(balanceKey, movements);
  }
  const periods = new Map<string, TimesheetLeavePeriod>();
  function periodFor(id: string, start: string, end: string): TimesheetLeavePeriod {
    const first = Number(start.slice(0, 4)), last = annualOnly ? Number(end.slice(0, 4)) : first;
    const period = { opening: 0, granted: 0, used: 0, expired: 0, closing: 0 };
    for (let y = first; y <= last; y++) {
      const movements = movementsByEmployee.get(id + ":" + y) ?? [];
      const before = y === first ? iso(new Date(Date.parse(start) - 86400000)) : (y - 1) + "-12-31";
      const opening = leaveSnapshot(movements, before, undefined, y).total;
      const closing = leaveSnapshot(movements, y === last ? end : y + "-12-31", undefined, y).total;
      if (y === first) period.opening = opening.closing;
      period.granted = round(period.granted + closing.total - opening.total);
      period.used = round(period.used + closing.used - opening.used);
      period.expired = round(period.expired + closing.expired - opening.expired);
      period.closing = closing.closing;
    }
    return period;
  }
  for (const id of ids) periods.set(id, periodFor(id, from, to));
  const hasPeriodBalance = (id: string, end: string) => movementsByEmployee.has(id + ":" + Number(end.slice(0, 4)));
  return { reasons: [...reasons.values()], byDay, periods, periodFor, hasPeriodBalance };
}
