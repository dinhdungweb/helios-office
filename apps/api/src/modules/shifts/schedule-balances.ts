import type { PrismaService } from "../../common/prisma/prisma.service";
import { localDate } from "../attendance/engine/zoned-time";
import { readOvertimePolicy } from "../attendance-requests/overtime-compensation.service";
import { totalsOf } from "../leave/leave-balances.service";
import { leaveSnapshot, type Movement } from "../leave/leave-report-math";

type RequestDays = { days?: { date: string; units: number }[]; ranges?: { date: string; minutes: number }[]; date?: string; minutes?: number; compensatory?: { minutesPerDay: number } };
type Ledger = { field: string; amount: unknown; effectiveDate: Date | null; createdAt: Date; kind: string; sourceKey: string | null; requestId: string | null; category: string | null };
export type ScheduleBalance = { opening: number; used: number; closing: number; addedHours?: number };

const round = (value: number) => Math.round(value * 100) / 100;

export function scheduleMovements(transactions: Ledger[], requests: Map<string, RequestDays>, year: number, carryOverExpiresAt: Date | null) {
  const movements: Movement[] = [];
  for (const entry of transactions) {
    const amount = Number(entry.amount);
    const payload = entry.requestId ? requests.get(entry.requestId) : undefined;
    const overtime = entry.field === "adjusted" && /^overtime-(credit|refund):/.test(entry.sourceKey ?? "");
    const days = entry.field === "used" ? payload?.days?.map(({ date, units }) => ({ date, weight: units }))
      : overtime ? (payload?.ranges ?? (payload?.date ? [{ date: payload.date, minutes: payload.minutes ?? 0 }] : []))
        .map(({ date, minutes }) => ({ date, weight: minutes })) : [];
    const validDays = days?.filter(({ date, weight }) => date.startsWith(`${year}-`) && Number.isFinite(weight) && weight > 0) ?? [];
    const total = validDays.reduce((sum, day) => sum + day.weight, 0);
    if (total > 0) {
      for (const day of validDays) {
        const portion = amount * day.weight / total;
        movements.push({ field: entry.field, amount: portion, date: day.date, category: entry.category });
        if (overtime && payload?.compensatory?.minutesPerDay) movements.push({
          field: "addedHours", amount: portion * payload.compensatory.minutesPerDay / 60, date: day.date
        });
      }
      continue;
    }
    const accrualMonth = /^accrual:(\d{4}-\d{2})/.exec(entry.sourceKey ?? "")?.[1];
    const date = entry.effectiveDate?.toISOString().slice(0, 10)
      ?? (accrualMonth ? `${accrualMonth}-01` : entry.kind === "carry_over" ? `${year}-01-01`
        : entry.kind === "expire" && carryOverExpiresAt ? new Date(carryOverExpiresAt.getTime() + 86400000).toISOString().slice(0, 10)
          : localDate(entry.createdAt.getTime(), "Asia/Ho_Chi_Minh"));
    movements.push({ field: entry.field, amount, date, category: entry.category });
  }
  return movements;
}

export async function loadScheduleBalances(prisma: PrismaService, employeeIds: string[], from: string, to: string) {
  const result = new Map<string, { annual: ScheduleBalance; compensatory: ScheduleBalance | null }>();
  if (!employeeIds.length) return result;
  const compensation = await readOvertimePolicy(prisma);
  const years = Array.from({ length: Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1 }, (_, i) => Number(from.slice(0, 4)) + i);
  const balances = await prisma.leaveBalance.findMany({
    where: { employeeId: { in: employeeIds }, year: { in: years }, OR: [
      { leaveType: { code: "annual" } }, ...(compensation ? [{ leaveTypeId: compensation.leaveTypeId }] : [])
    ] },
    include: { transactions: true, leaveType: { select: { code: true } } }
  });
  const requestIds = [...new Set(balances.flatMap((balance) => balance.transactions.flatMap((entry) => entry.requestId ? [entry.requestId] : [])))];
  const requests = requestIds.length ? await prisma.request.findMany({ where: { id: { in: requestIds } }, select: { id: true, payload: true } }) : [];
  const payloads = new Map(requests.map(({ id, payload }) => [id, payload as RequestDays]));
  for (const id of employeeIds) {
    const aggregate = (type: "annual" | "compensatory") => {
      let opening = 0, closing = 0, used = 0, addedHours = 0;
      for (const year of years) {
        const start = from > `${year}-01-01` ? from : `${year}-01-01`;
        const end = to < `${year}-12-31` ? to : `${year}-12-31`;
        const movements: Movement[] = [];
        for (const balance of balances.filter((row) => row.employeeId === id && (type === "annual" ? row.leaveType.code === "annual" : row.leaveTypeId === compensation?.leaveTypeId) && row.year === year)) {
          movements.push(...scheduleMovements(balance.transactions, payloads, year, balance.carryOverExpiresAt));
          const sums = new Map<string, number>();
          for (const entry of balance.transactions) sums.set(entry.field, (sums.get(entry.field) ?? 0) + Number(entry.amount));
          for (const [field, value] of Object.entries(totalsOf(balance))) {
            const difference = value - (sums.get(field) ?? 0);
            if (Math.abs(difference) > 0.001) movements.push({ field, amount: difference, date: `${year}-01-01` });
          }
        }
        const before = new Date(Date.parse(start) - 86400000).toISOString().slice(0, 10);
        const initial = leaveSnapshot(movements, before, undefined, year).total;
        const final = leaveSnapshot(movements, end, undefined, year).total;
        if (year === years[0]) opening = initial.closing;
        if (year === years[years.length - 1]) closing = final.closing;
        used += final.used - initial.used;
        addedHours += movements.filter((entry) => entry.field === "addedHours" && entry.date >= start && entry.date <= end).reduce((sum, entry) => sum + entry.amount, 0);
      }
      return { opening: round(opening), used: round(used), closing: round(closing), ...(type === "compensatory" ? { addedHours: round(addedHours) } : {}) };
    };
    result.set(id, { annual: aggregate("annual"), compensatory: compensation ? aggregate("compensatory") : null });
  }
  return result;
}
