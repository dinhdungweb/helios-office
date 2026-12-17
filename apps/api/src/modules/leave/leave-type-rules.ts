import { BadRequestException } from "@nestjs/common";
import type { LeaveType, Prisma } from "@prisma/client";
import { absencePeriod, appliesToAbsence } from "../attendance-requests/absence-reasons";
import { localDate } from "../attendance/engine/zoned-time";
import { ANNUAL_LEAVE_CODE, type LeaveBalancesService } from "./leave-balances.service";
import type { LeaveDay } from "./leave-rules";

type Tx = Prisma.TransactionClient;
type Application = { employeeId: string; days: LeaveDay[]; firstDate: string; requestId?: string };

const LIMITS = [
  ["week", "maxDaysWeek", "tuần"],
  ["month", "maxDaysMonth", "tháng"],
  ["quarter", "maxDaysQuarter", "quý"],
  ["year", "maxDaysYear", "năm"]
] as const;

const DAY = 86_400_000;
const round2 = (value: number) => Math.round(value * 100) / 100;
const dbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);

export async function leavePerson(tx: Pick<Tx, "employee">, employeeId: string) {
  return tx.employee.findUnique({ where: { id: employeeId }, select: { departmentId: true, positionId: true, userAccountId: true } });
}

// LV-37: the rules HR sets on a leave reason, with the meaning 1Office gives them.
export async function assertLeaveTypeRules(tx: Tx, leaveType: LeaveType, application: Application, balances: Pick<LeaveBalancesService, "annualLeft">) {
  const { employeeId, days, firstDate, requestId } = application;

  const person = await leavePerson(tx, employeeId);
  if (!person || !appliesToAbsence(person, leaveType)) throw new BadRequestException(`${leaveType.name} không áp dụng cho nhân sự này.`);

  if (leaveType.minDaysBefore) {
    // A request sent back for changes keeps the day it was first sent.
    const sent = requestId ? await tx.approvalAction.findFirst({ where: { requestId, action: "submit" }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }) : null;
    const today = localDate((sent?.createdAt ?? new Date()).getTime(), "Asia/Ho_Chi_Minh");
    if ((dbDate(firstDate).getTime() - dbDate(today).getTime()) / DAY < leaveType.minDaysBefore) {
      throw new BadRequestException(`${leaveType.name} phải được tạo trước ngày bắt đầu nghỉ ít nhất ${leaveType.minDaysBefore} ngày.`);
    }
  }

  if (leaveType.requireAnnualUsed && leaveType.code !== ANNUAL_LEAVE_CODE) {
    const threshold = Number(leaveType.annualUsedThreshold ?? 0);
    for (const year of new Set(days.map((day) => Number(day.date.slice(0, 4))))) {
      const left = await balances.annualLeft(tx, employeeId, year);
      if (left !== null && left > 0 && left >= threshold) {
        throw new BadRequestException(`Còn ${left} ngày phép năm ${year}. Hãy dùng hết phép năm trước khi chọn lý do ${leaveType.name}.`);
      }
    }
  }

  await assertPeriodLimits(tx, leaveType, employeeId, days, requestId);
}

// Counts pending and approved requests of the same type together with this one, in each calendar period it touches.
async function assertPeriodLimits(tx: Tx, leaveType: LeaveType, employeeId: string, days: LeaveDay[], requestId?: string) {
  const limits = LIMITS.filter(([, field]) => leaveType[field] !== null);
  if (limits.length === 0) return;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"leave-limit:" + employeeId},0))`;

  const checks = limits.flatMap(([period, field, label]) => {
    const periods = new Map(days.map((day) => absencePeriod(day.date, period)).map(([from, until]) => [from, until]));
    return [...periods].map(([from, until]) => ({ from, until, label, maximum: Number(leaveType[field]) }));
  });
  const from = checks.map((check) => check.from).sort()[0];
  const until = checks.map((check) => check.until).sort().at(-1)!;
  const others = await tx.request.findMany({
    where: {
      type: "leave",
      subType: leaveType.code,
      requesterId: employeeId,
      status: { in: ["pending", "approved"] },
      fromDate: { lt: dbDate(until) },
      toDate: { gte: dbDate(from) },
      ...(requestId ? { id: { not: requestId } } : {})
    },
    select: { payload: true }
  });
  const taken = others.flatMap((other) => (other.payload as { days?: LeaveDay[] } | null)?.days ?? []);

  for (const check of checks) {
    const sum = (list: LeaveDay[]) => round2(list.filter((day) => day.date >= check.from && day.date < check.until).reduce((total, day) => total + day.units, 0));
    const used = sum(taken);
    const wanted = sum(days);
    if (round2(used + wanted) > check.maximum) {
      throw new BadRequestException(`${leaveType.name} tối đa ${check.maximum} ngày/${check.label}: đã dùng ${used} ngày, đơn cần ${wanted} ngày.`);
    }
  }
}

// "Đính kèm file: Bắt buộc". Files are added to the draft, so this is checked when the request is sent.
export async function assertLeaveDocument(tx: Tx, leaveType: Pick<LeaveType, "name" | "requiresDocument">, requestId: string) {
  if (!leaveType.requiresDocument) return;
  const files = await tx.storedFile.count({ where: { ownerType: "Request", ownerId: requestId, purpose: "request_attachment", status: "ready" } });
  if (files === 0) throw new BadRequestException(`${leaveType.name} bắt buộc đính kèm file.`);
}
