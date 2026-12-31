import {compensationBalance} from "./compensation-balance";
import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestSummary, type RequestTypeHandler } from "../approvals/engine/request-types";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { LeaveBalancesService } from "./leave-balances.service";
import { addDays, localDate, zonedInstant } from "../attendance/engine/zoned-time";
import { readRequestRules } from "../attendance-requests/request-rules";
import { actualDayShifts, leaveUnits, parseTime, unitsByYear, type LeaveDay, type LeaveRange, type LeaveShiftLookup, type MinUnit } from "./leave-rules";
import { LeaveScheduleService } from "./leave-schedule.service";
import { assertLeaveDocument, assertLeaveTypeRules } from "./leave-type-rules";
import { LeavePayloadDto } from "./leave.dto";

type Tx = Prisma.TransactionClient;

// What a leave request stores in Request.payload once prepared.
export type LeavePayload = {
  leaveTypeCode: string;
  leaveTypeName: string;
  paid: boolean;
  deductsBalance: boolean;
  ranges: LeaveRange[];
  reason: string | null;
  descriptionFormat?: "markdown";
  days: LeaveDay[];
  // LV-40: counted by calendar day, so days without a shift count too.
  actualDays?: true;
  // LV-40: shown as entered instead of one line per day.
  wholeRanges?: true;
};

export function leavePayloadOf(request: Pick<Request, "payload">): LeavePayload {
  const payload = (request.payload ?? {}) as Partial<LeavePayload>;
  return {
    leaveTypeCode: payload.leaveTypeCode ?? "",
    leaveTypeName: payload.leaveTypeName ?? "",
    paid: payload.paid ?? false,
    deductsBalance: payload.deductsBalance ?? false,
    ranges: payload.ranges ?? [],
    reason: payload.reason ?? null,
    days: payload.days ?? [],
    ...(payload.actualDays ? { actualDays: true as const } : {})
  };
}

const dayReason = { holiday: "ngày nghỉ lễ", day_off: "ngày nghỉ tuần", unassigned: "ngày chưa phân ca" };

// An explicit shift selection has a calendar duration even on an unscheduled
// date (Trial 1196). Keep its boundaries for the detail grid, but never invent
// a shift, reserve a balance or write a paid adjustment for that date.
function unscheduledDays(ranges: LeaveRange[], shiftOn: LeaveShiftLookup, minUnit: MinUnit): LeaveDay[] {
  if (!shiftOn.freeReason || ranges.some(r => !r.fromHalf || !r.toHalf || r.fromTime || r.toTime)) return [];
  const dates = new Map<string, LeaveDay>();
  for (const range of ranges) {
    for (let date = range.fromDate; date <= range.toDate; date = addDays(date, 1)) {
      if (shiftOn(date) || !shiftOn.freeReason(date)) return [];
      if (dates.has(date)) throw new BadRequestException(`Ngày ${date} bị chọn trùng ở hai khoảng thời gian.`);
      const half = date === range.fromDate && range.fromHalf === "second" ? "second" :
        date === range.toDate && range.toHalf === "first" ? "first" : undefined;
      if (half && minUnit === "day") throw new BadRequestException(`Loại nghỉ này chỉ nghỉ cả ngày (ngày ${date} đang chọn một phần ngày).`);
      dates.set(date, { date, units: 0, minutes: 0, ...(half ? { half } : {}) });
    }
  }
  return [...dates.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function withoutScheduledTime(payload: LeavePayload) {
  return payload.days.length > 0 && payload.days.every(d => d.units === 0 && d.minutes === 0);
}
// LV-40: "Không cho phép tạo đơn xin nghỉ vào ngày chưa phân ca / ngày nghỉ tuần hoặc nghỉ lễ".
export function blockedLeaveDay(ranges: Pick<LeaveRange, "fromDate" | "toDate">[], shiftOn: LeaveShiftLookup, rules: { blockUnassigned: boolean; blockDayOff: boolean }) {
  if (!shiftOn.freeReason || (!rules.blockUnassigned && !rules.blockDayOff)) return null;
  for (const { fromDate, toDate } of ranges) {
    for (let date = fromDate; date <= toDate; date = addDays(date, 1)) {
      const reason = shiftOn.freeReason(date);
      if (reason && (reason === "unassigned" ? rules.blockUnassigned : rules.blockDayOff)) {
        return `Ngày ${date.split("-").reverse().join("/")} là ${dayReason[reason]}, không tạo được đơn xin nghỉ.`;
      }
    }
  }
  return null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;

// The time window of part-day leave on a date (start time on the first day, end time on the last),
// or null for a whole day.
export function leaveWindow(ranges: LeaveRange[], date: string, timeZone: string): { start: Date; end: Date } | null {
  const range = ranges.find((item) => item.fromDate <= date && date <= item.toDate);
  if (!range) return null;
  const from = date === range.fromDate ? parseTime(range.fromTime) : null;
  const to = date === range.toDate ? parseTime(range.toTime) : null;
  if (from === null && to === null) return null;
  return { start: new Date(zonedInstant(date, from ?? 0, timeZone)), end: new Date(zonedInstant(date, to ?? 1440 - 1, timeZone)) };
}

// The "leave" request type (LV-09 → LV-16, docs/design/approval-engine.md §6–7).
@Injectable()
export class LeaveRequestHandler implements RequestTypeHandler<LeavePayload>, OnModuleInit {
  readonly type = "leave" as const;

  constructor(
    private readonly registry: RequestTypeRegistry,
    private readonly balances: LeaveBalancesService,
    private readonly schedule: LeaveScheduleService,
    private readonly recalc: AttendanceRecalcService
  ) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown, context: HandlerContext & { requestId?: string }): Promise<{ payload: LeavePayload; summary: RequestSummary }> {
    const dto = plainToInstance(LeavePayloadDto, raw ?? {});
    const problems = await validate(dto, { whitelist: true });
    if (problems.length > 0) throw new BadRequestException("Thông tin đơn nghỉ chưa hợp lệ: cần loại nghỉ và ít nhất một khoảng thời gian (ngày YYYY-MM-DD, giờ HH:mm).");

    const { tx, requesterId } = context;
    const leaveType = await tx.leaveType.findUnique({ where: { code: dto.leaveTypeCode } });
    if (!leaveType || leaveType.status !== "active") throw new BadRequestException("Loại nghỉ không tồn tại hoặc đã ngừng sử dụng.");

    const from = dto.ranges.map((range) => range.fromDate).sort()[0];
    const to = dto.ranges.map((range) => range.toDate).sort().at(-1)!;
    // AT-41 "Hệ số làm tròn phép": decimals kept on hour-based leave.
    const rounding = await tx.attendancePolicy.findUnique({ where: { id: "default" }, select: { leaveRoundingDecimals: true, unpaidLeaveCancelsHoliday: true } });
    // AT-56: unpaid leave then also takes the holidays of an administrative shift.
    const shiftOn = await this.schedule.load(tx, requesterId, from, to, { holidayShifts: rounding?.unpaidLeaveCancelsHoliday === true && !leaveType.paid });
    const { leave: rules } = await readRequestRules(tx);
    // A type taken by the hour stays so. The setting lets the others, except whole days, be taken by the hour too.
    const minUnit = rules.hourly && leaveType.minUnit === "half_day" ? "hour" : leaveType.minUnit as MinUnit;
    if (minUnit === "half_day" && dto.ranges.some((range) => range.fromTime || range.toTime)) {
      throw new BadRequestException("Đơn xin nghỉ đang chọn theo ca, chưa cho phép xin nghỉ theo giờ. Hãy chọn nửa ca đầu hoặc nửa ca sau.");
    }
    const blocked = blockedLeaveDay(dto.ranges, shiftOn, rules);
    if (blocked) throw new BadRequestException(blocked);
    const countedShiftOn = rules.actualDays ? actualDayShifts(shiftOn) : shiftOn;
    const computed = leaveUnits(dto.ranges, countedShiftOn, minUnit, rounding?.leaveRoundingDecimals ?? 2);
    if (computed.errors.length > 0) throw new BadRequestException(computed.errors[0]);
    if (!computed.days.length && !rules.actualDays) computed.days = unscheduledDays(dto.ranges, shiftOn, minUnit);
    if (!computed.days.length || (computed.total <= 0 && computed.days.some(day => day.minutes > 0))) {
      throw new BadRequestException("Khoảng thời gian đã chọn không có ngày làm việc nào.");
    }
    if (leaveType.maxDaysPerRequest !== null && computed.total > Number(leaveType.maxDaysPerRequest)) {
      throw new BadRequestException(`${leaveType.name} tối đa ${Number(leaveType.maxDaysPerRequest)} ngày mỗi đơn.`);
    }

    await this.assertNoOverlap(tx, requesterId, computed.days, from, to, context.requestId, countedShiftOn);
    await this.assertPeriodsOpen(tx, computed.days.map((day) => day.date));

    if (!leaveType.allowDuringProbation) {
      const employee = await tx.employee.findUnique({ where: { id: requesterId }, select: { officialStartDate: true } });
      const official = employee?.officialStartDate ? localDate(employee.officialStartDate.getTime(), "Asia/Ho_Chi_Minh") : null;
      if (official && computed.days[0].date < official) {
        throw new BadRequestException(`Đang trong thời gian thử việc (chính thức từ ${official}), chưa dùng được ${leaveType.name.toLocaleLowerCase("vi")}.`);
      }
    }
    await assertLeaveTypeRules(tx, leaveType, { employeeId: requesterId, days: computed.days, firstDate: from, requestId: context.requestId }, this.balances);
    if (leaveType.deductsBalance && computed.total > 0) await this.assertBalance(tx, requesterId, leaveType.id, leaveType.name, computed.days);

    const payload: LeavePayload = {
      leaveTypeCode: leaveType.code,
      leaveTypeName: leaveType.name,
      paid: leaveType.paid,
      deductsBalance: leaveType.deductsBalance,
      ranges: dto.ranges.map((range) => ({
        fromDate: range.fromDate,
        toDate: range.toDate,
        fromTime: range.fromTime ?? null,
        toTime: range.toTime ?? null,
        ...(range.fromHalf ? { fromHalf: range.fromHalf } : {}),
        ...(range.toHalf ? { toHalf: range.toHalf } : {})
      })),
      reason: dto.reason?.trim() || null,
      ...(dto.descriptionFormat === "markdown" && dto.reason?.trim() ? { descriptionFormat: dto.descriptionFormat } : {}),
      days: computed.days,
      ...(rules.actualDays ? { actualDays: true as const } : {}),
      ...(rules.splitDays ? {} : { wholeRanges: true as const })
    };
    return {
      payload,
      summary: {
        title: leaveType.name,
        subType: leaveType.code,
        fromDate: new Date(`${computed.days[0].date}T00:00:00.000Z`),
        toDate: new Date(`${computed.days.at(-1)!.date}T00:00:00.000Z`),
        quantity: computed.total,
        unit: "day"
      }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [
      { key: "total_days", label: "Số ngày nghỉ", kind: "number" },
      { key: "leave_type", label: "Loại nghỉ (mã)", kind: "text" },
      { key: "paid", label: "Có hưởng lương", kind: "boolean" },
      { key: "deducts_balance", label: "Trừ quỹ phép", kind: "boolean" }
    ];
  }

  conditionRecord(request: Request) {
    const payload = leavePayloadOf(request);
    return {
      total_days: round2(payload.days.reduce((sum, day) => sum + day.units, 0)),
      leave_type: payload.leaveTypeCode,
      paid: payload.paid,
      deducts_balance: payload.deductsBalance
    };
  }

  affectedDates(request: Request) {
    return leavePayloadOf(request).days.map((day) => day.date);
  }

  private async verifyUnscheduled(request: Request, context: HandlerContext, payload: LeavePayload) {
    const { payload: current } = await this.prepare(
      { leaveTypeCode: payload.leaveTypeCode, ranges: payload.ranges },
      { ...context, requestId: request.id }
    );
    if (!withoutScheduledTime(current)) {
      throw new BadRequestException("Lịch ca đã thay đổi. Hãy cập nhật đơn nghỉ trước khi duyệt.");
    }
  }

  // Reserve the days so two pending requests cannot overspend (§7.2).
  async onSubmitted(request: Request, context: HandlerContext) {
    const payload = leavePayloadOf(request);
    const leaveType = await context.tx.leaveType.findUniqueOrThrow({ where: { code: payload.leaveTypeCode } });
    if (withoutScheduledTime(payload)) {
      await this.verifyUnscheduled(request, context, payload);
      await assertLeaveDocument(context.tx, leaveType, request.id);
      return;
    }
    // Drafts are not counted, so two of them may pass on their own. Check again now that this one counts.
    const firstDate = [...payload.ranges.map((range) => range.fromDate), ...payload.days.map((day) => day.date)].sort()[0];
    await assertLeaveTypeRules(context.tx, leaveType, { employeeId: request.requesterId, days: payload.days, firstDate, requestId: request.id }, this.balances);
    await assertLeaveDocument(context.tx, leaveType, request.id);
    if (!payload.deductsBalance) return;
    await this.assertBalance(context.tx, request.requesterId, leaveType.id, leaveType.name, payload.days);
    for (const [year, amount] of unitsByYear(payload.days)) {
      await this.balances.post(context.tx, { employeeId: request.requesterId, leaveTypeId: leaveType.id, year, field: "pending", amount, kind: "reserve", requestId: request.id, actorId: context.actorId, reason: request.code });
    }
  }

  async onWithdrawn(request: Request, context: HandlerContext) {
    await this.move(context, request, "pending", null, "release");
  }

  // AT-22: the leave goes on the timesheet as one adjustment per day, then those days are recalculated.
  async onApproved(request: Request, context: HandlerContext) {
    const payload = leavePayloadOf(request);
    if (withoutScheduledTime(payload)) {
      await this.verifyUnscheduled(request, context, payload);
      this.recalculateLater(request, context);
      return;
    }
    await this.move(context, request, "pending", "used", "use");
    const policy = await context.tx.attendancePolicy.findUnique({ where: { id: "default" }, select: { timezone: true } });
    const timeZone = policy?.timezone ?? "Asia/Ho_Chi_Minh";
    await context.tx.attendanceAdjustment.createMany({
      data: payload.days.map((day) => {
        const window = day.window
          ? { start: new Date(zonedInstant(day.date, day.window.start, timeZone)), end: new Date(zonedInstant(day.date, day.window.end, timeZone)) }
          : leaveWindow(payload.ranges, day.date, timeZone);
        return {
          employeeId: request.requesterId,
          workDate: new Date(`${day.date}T00:00:00.000Z`),
          type: "leave" as const,
          workUnits: day.units,
          paid: payload.paid,
          punchesSet: false,
          ...(payload.actualDays ? { before: { actualDay: true } } : {}),
          checkIn: window?.start ?? null,
          checkOut: window?.end ?? null,
          reason: `${request.code} · ${payload.leaveTypeName}`,
          sourceRequestId: request.id,
          createdById: context.actorId ?? null
        };
      })
    });
    this.recalculateLater(request, context);
  }

  async onCancelledAfterApproval(request: Request, context: HandlerContext) {
    await this.move(context, request, "used", null, "refund");
    await context.tx.attendanceAdjustment.updateMany({
      where: { sourceRequestId: request.id, revokedAt: null },
      data: { revokedAt: new Date(), revokedById: context.actorId ?? null }
    });
    this.recalculateLater(request, context);
  }

  private recalculateLater(request: Request, context: HandlerContext) {
    const dates = leavePayloadOf(request).days.map((day) => day.date).sort();
    if (dates.length === 0) return;
    context.defer?.("Tính lại công", () =>
      this.recalc.request({ from: dates[0], to: dates.at(-1)!, employeeIds: [request.requesterId], reason: "request", requestedById: context.actorId })
    );
  }

  // Takes back what the request holds on `from`, adding it to `to` when given.
  private async move(context: HandlerContext, request: Request, from: "pending" | "used", to: "used" | null, kind: string) {
    for (const held of await this.balances.heldBy(context.tx, request.id, from)) {
      await this.balances.post(context.tx, { ...held, field: from, amount: -held.amount, kind: to ? "release" : kind, requestId: request.id, actorId: context.actorId, reason: request.code });
      if (to) await this.balances.post(context.tx, { ...held, field: to, amount: held.amount, kind, requestId: request.id, actorId: context.actorId, reason: request.code });
    }
  }

  private async assertBalance(tx: Tx, employeeId: string, leaveTypeId: string, name: string, days: LeaveDay[]) {
    for (const [year, amount] of unitsByYear(days)) {
      const requestDate = days.filter(day => Number(day.date.slice(0, 4)) === year).map(day => day.date).sort().at(-1);
      const exact=await compensationBalance(tx,[employeeId],year,leaveTypeId,requestDate);
      if(exact){
        const balance=await tx.leaveBalance.findUnique({where:{employeeId_leaveTypeId_year:{employeeId,leaveTypeId,year}}});
        const needed=days.filter(d=>d.date.startsWith(year+"-")).reduce((n,d)=>n+d.minutes,0);
        if(needed>exact.forEmployee(employeeId,Number(balance?.pending??0)).free+1e-6)
          throw new BadRequestException("Số giờ vượt quá quỹ nghỉ bù và hạn mức được ứng.");
        continue;
      }
      const available = await this.balances.available(tx, employeeId, leaveTypeId, year, requestDate);
      if (amount > available) {
        throw new BadRequestException(`Không đủ ${name.toLocaleLowerCase("vi")} năm ${year}: còn ${available} ngày, đơn cần ${amount} ngày.`);
      }
    }
  }

  // LV-15: no two pending / approved leave requests may cover more than a full shift on one date.
  private async assertNoOverlap(tx: Tx, requesterId: string, days: LeaveDay[], from: string, to: string, requestId: string | undefined, shiftOn: Awaited<ReturnType<LeaveScheduleService["load"]>>) {
    const others = await tx.request.findMany({
      where: {
        type: "leave",
        requesterId,
        status: { in: ["pending", "approved"] },
        fromDate: { lte: new Date(`${to}T00:00:00.000Z`) },
        toDate: { gte: new Date(`${from}T00:00:00.000Z`) },
        ...(requestId ? { id: { not: requestId } } : {})
      },
      select: { code: true, payload: true }
    });
    for (const other of others) {
      const taken = new Map(leavePayloadOf(other).days.map((day) => [day.date, day]));
      for (const day of days) {
        const already = taken.get(day.date);
        if (!already) continue;
        const shift = shiftOn(day.date);
        if (!shift || (day.half && already.half === day.half) || already.minutes + day.minutes > shift.requiredMinutes) {
          throw new BadRequestException(`Ngày ${day.date} đã có đơn nghỉ ${other.code}.`);
        }
      }
    }
  }

  private async assertPeriodsOpen(tx: Tx, dates: string[]) {
    const months = [...new Set(dates.map((date) => date.slice(0, 7)))];
    const locked = await tx.attendancePeriod.findMany({ where: { month: { in: months }, status: "locked" }, select: { month: true } });
    if (locked.length > 0) throw new BadRequestException(`Kỳ công ${locked.map((item) => item.month).join(", ")} đã chốt, không tạo đơn nghỉ cho những ngày này được.`);
  }
}
