import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestSummary, type RequestTypeHandler } from "../approvals/engine/request-types";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { addDays, zonedInstant } from "../attendance/engine/zoned-time";
import { OvertimePayloadDto, OvertimeRangesDto } from "./attendance-requests.dto";
import { OvertimeCompensationService, type CompensatoryCredit } from "./overtime-compensation.service";
import { assertOvertimeLimits, checkSubmittedOvertime } from "./overtime-limits";
import {
  assertPeriodsOpen,
  dbDate,
  formatMinutes,
  overlaps,
  parseMinute,
  parsePayload,
  recalculateLater,
  resolveDay,
  revokeAdjustments,
  sameTypeRequests,
  timeZoneOf
} from "./request-day";

export type OvertimeKind = "weekday" | "day_off" | "holiday";
export const OVERTIME_KIND_LABEL: Record<OvertimeKind | "mixed", string> = { weekday: "Ngày thường", day_off: "Ngày nghỉ", holiday: "Ngày lễ", mixed: "Nhiều loại ngày" };

type OvertimeRange = {
  rowReason?: string; attendanceLocation?: string; attendancePosition?: string; note?: string;
  date: string;
  fromTime: string;
  toTime: string;
  // The end is on the next day.
  overnight: boolean;
  minutes: number;
  kind: OvertimeKind;
  kindLabel: string;
  shiftCode: string | null;
};

export type OvertimePayload = Omit<OvertimeRange, "kind"> & {
  kind: OvertimeKind | "mixed";
  reason: string | null;
  ranges?: OvertimeRange[];
  compensatory?: CompensatoryCredit;
  attendanceCloseRequested?: boolean;
};

export function overtimePayloadOf(request: Pick<Request, "payload">): OvertimePayload {
  const payload = (request.payload ?? {}) as Partial<OvertimePayload>;
  const kind = payload.kind ?? "weekday";
  return {
    date: payload.date ?? "",
    fromTime: payload.fromTime ?? "00:00",
    toTime: payload.toTime ?? "00:00",
    overnight: payload.overnight ?? false,
    minutes: payload.minutes ?? 0,
    kind,
    kindLabel: OVERTIME_KIND_LABEL[kind],
    shiftCode: payload.shiftCode ?? null,
    reason: payload.reason ?? null,
    ranges: payload.ranges
  };
}

const MAX_MINUTES = 16 * 60;

// Minutes from the start of the OT date (the end may pass 24:00).
function spanOf(payload: Pick<OvertimePayload, "fromTime" | "toTime">) {
  const start = parseMinute(payload.fromTime);
  let end = parseMinute(payload.toTime);
  if (end <= start) end += 1440;
  return { start, end };
}

function rangesOf(payload: OvertimePayload): OvertimeRange[] {
  if (payload.ranges?.length) return payload.ranges;
  const { kind, ...rest } = payload;
  return [{ ...rest, kind: kind === "mixed" ? "weekday" : kind }];
}

function absoluteSpan(range: Pick<OvertimeRange, "date" | "fromTime" | "toTime">) {
  const base = dbDate(range.date).getTime() / 60_000;
  const { start, end } = spanOf(range);
  return { start: base + start, end: base + end };
}

// LV-18: overtime (docs/design/approval-engine.md §6). The kind (weekday / day off / holiday) comes
// from the schedule and holiday list, not from the requester. Approved, the window is an "overtime"
// adjustment and the day's overtimeMinutes shows the approved time.
@Injectable()
export class OvertimeRequestHandler implements RequestTypeHandler<OvertimePayload>, OnModuleInit {
  readonly type = "overtime" as const;

  constructor(
    private readonly registry: RequestTypeRegistry,
    private readonly recalc: AttendanceRecalcService,
    private readonly compensation: OvertimeCompensationService
  ) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown, context: HandlerContext & { requestId?: string }, checkLimits = true): Promise<{ payload: OvertimePayload; summary: RequestSummary }> {
    const message = "Thông tin đơn làm thêm chưa hợp lệ: cần ngày (YYYY-MM-DD), giờ bắt đầu và kết thúc (HH:mm).";
    const dto = raw && typeof raw === "object" && "ranges" in raw && raw.ranges !== undefined
      ? await parsePayload(OvertimeRangesDto, raw, message)
      : await parsePayload(OvertimePayloadDto, raw, message);
    const ranges = ("ranges" in dto ? dto.ranges : [dto]).slice().sort((a, b) => a.date.localeCompare(b.date) || a.fromTime.localeCompare(b.fromTime));
    const { tx, requesterId } = context;
    const dates = [...new Set(ranges.map((range) => range.date))];
    const days = new Map(await Promise.all(dates.map(async (date) => [date, await resolveDay(tx, requesterId, date)] as const)));
    const normalized = ranges.map((range, index): OvertimeRange => {
      const span = spanOf(range);
      const minutes = span.end - span.start;
      if (minutes < 15) throw new BadRequestException("Thời gian làm thêm tối thiểu 15 phút.");
      if (index > 0 && overlaps(absoluteSpan(range), absoluteSpan(ranges[index - 1]))) {
        throw new BadRequestException(`Các khoảng làm thêm bị trùng vào ngày ${range.date}.`);
      }
      const day = days.get(range.date)!;
      if (!day.employed) throw new BadRequestException(`Ngày ${range.date} bạn chưa (hoặc không còn) làm việc tại công ty.`);
      const holiday = day.holiday && day.holiday.type !== "compensatory_workday";
      const kind: OvertimeKind = holiday ? "holiday" : day.shift ? "weekday" : "day_off";
      for (const assignedShift of day.shifts ?? (day.shift ? [day.shift] : [])) {
        const { startMinute: start, endMinute: end } = assignedShift;
        if (overlaps(span, { start, end: end <= start ? end + 1440 : end })) {
          throw new BadRequestException(`Giờ làm thêm trùng với ca ${assignedShift.code} (${minuteLabel(start)} – ${minuteLabel(end)}). Hãy chọn giờ ngoài ca.`);
        }
      }
      return { ...(range.rowReason?.trim() ? { rowReason: range.rowReason.trim() } : {}), ...(range.attendanceLocation?.trim() ? { attendanceLocation: range.attendanceLocation.trim() } : {}), ...(range.attendancePosition?.trim() ? { attendancePosition: range.attendancePosition.trim() } : {}), ...(range.note?.trim() ? { note: range.note.trim() } : {}), date: range.date, fromTime: range.fromTime, toTime: range.toTime, overnight: span.end > 1440, minutes, kind, kindLabel: OVERTIME_KIND_LABEL[kind], shiftCode: day.shift?.code ?? null };
    });
    const minutes = normalized.reduce((sum, range) => sum + range.minutes, 0);
    if (minutes > MAX_MINUTES) throw new BadRequestException("Thời gian làm thêm tối đa 16 giờ mỗi đơn.");
    const from = dates[0];
    const to = dates[dates.length - 1];
    const spans = normalized.map(absoluteSpan);
    const existing = await Promise.all([this.type, "shift_extension"].map((type) =>
      sameTypeRequests(tx, type, requesterId, addDays(from, -1), addDays(to, 1), context.requestId)
    ));
    for (const other of existing.flat()) {
      const conflict = rangesOf(overtimePayloadOf(other)).find((taken) => taken.date && spans.some((span) => overlaps(span, absoluteSpan(taken))));
      if (conflict) throw new BadRequestException(`Ngày ${conflict.date} từ ${conflict.fromTime} đến ${conflict.toTime} đã có đơn làm thêm ${other.code}.`);
    }
    await assertPeriodsOpen(tx, dates, "đơn làm thêm");
    if (checkLimits) await assertOvertimeLimits(tx, requesterId, normalized, context.requestId);

    const first = normalized[0];
    const kind = normalized.every((range) => range.kind === first.kind) ? first.kind : "mixed";
    const payload: OvertimePayload = {
      ...first,
      minutes,
      kind,
      kindLabel: OVERTIME_KIND_LABEL[kind],
      ...("ranges" in dto ? { ranges: normalized } : {}),
      ...(dto.compensationMode === "leave" ? { compensatory: await this.compensation.prepare(tx, normalized) } : {}),
      ...(dto.attendanceCloseRequested ? { attendanceCloseRequested: true } : {}),
      reason: dto.reason?.trim() || null
    };
    return {
      payload,
      summary: {
        title: `Làm thêm ${OVERTIME_KIND_LABEL[kind].toLocaleLowerCase("vi")} (${formatMinutes(minutes)})`,
        subType: kind,
        fromDate: dbDate(from),
        toDate: dbDate(to),
        quantity: Math.round((minutes / 60) * 100) / 100,
        unit: "hour"
      }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [
      { key: "hours", label: "Số giờ làm thêm", kind: "number" },
      { key: "overtime_kind", label: "Loại làm thêm (weekday / day_off / holiday / mixed)", kind: "text" },
      { key: "compensation_mode", label: "Cách tính làm thêm (work / leave)", kind: "text" },
      { key: "attendance_close_requested", label: "Yêu cầu chốt công (yes / no)", kind: "text" }
    ];
  }

  conditionRecord(request: Request) {
    const payload = overtimePayloadOf(request);
    const saved = request.payload as Partial<OvertimePayload>;
    return { hours: Math.round((payload.minutes / 60) * 100) / 100, overtime_kind: payload.kind,
      compensation_mode: saved.compensatory ? "leave" : "work", attendance_close_requested: saved.attendanceCloseRequested ? "yes" : "no"
    };
  }

  prepareCompensatoryLeave(tx: HandlerContext["tx"], ranges: Array<{ date: string; minutes: number }>) {
    return this.compensation.prepare(tx, ranges);
  }

  async creditCompensatoryLeave(request: Request, context: HandlerContext) {
    const credit = (request.payload as Partial<OvertimePayload>).compensatory;
    if (credit) await this.compensation.grant(request, context, credit);
  }

  async onSubmitted(request: Request, context: HandlerContext) {
    await checkSubmittedOvertime(context.tx, request);
  }

  affectedDates(request: Request) {
    // AT-52: an overnight window can also count on the next date, depending on the policy.
    return [...new Set(rangesOf(overtimePayloadOf(request)).flatMap((range) => spanOf(range).end > 1440 ? [range.date, addDays(range.date, 1)] : [range.date]))];
  }

  async onApproved(request: Request, context: HandlerContext) {
    const timeZone = await timeZoneOf(context.tx);
    const compensatory = Boolean((request.payload as Partial<OvertimePayload>).compensatory);
    await this.creditCompensatoryLeave(request, context);
    await context.tx.attendanceAdjustment.createMany({
      data: rangesOf(overtimePayloadOf(request)).map((range) => {
        const span = spanOf(range);
        return {
        employeeId: request.requesterId,
        workDate: dbDate(range.date),
        type: "overtime",
        ...(compensatory ? { paid: false } : {}),
        punchesSet: false,
        checkIn: new Date(zonedInstant(range.date, span.start, timeZone)),
        checkOut: new Date(zonedInstant(range.date, span.end, timeZone)),
        reason: `${request.code} · Làm thêm ${range.kindLabel.toLocaleLowerCase("vi")}`,
        sourceRequestId: request.id,
        createdById: context.actorId ?? null
        };
      })
    });
    recalculateLater(this.recalc, request, context, this.affectedDates(request));
  }

  async onCancelledAfterApproval(request: Request, context: HandlerContext) {
    if ((request.payload as Partial<OvertimePayload>).compensatory) await this.compensation.refund(request, context);
    await revokeAdjustments(request, context);
    recalculateLater(this.recalc, request, context, this.affectedDates(request));
  }
}

function minuteLabel(minute: number) {
  const value = minute % 1440;
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}
