import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestSummary, type RequestTypeHandler } from "../approvals/engine/request-types";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { addDays, zonedInstant } from "../attendance/engine/zoned-time";
import { CheckinOutPayloadDto } from "./attendance-requests.dto";
import { assertCatalogLimit, catalogChoices, catalogUses, chosenItem, type CatalogItem } from "./request-catalogs";
import { assertPeriodsOpen, dbDate, parseMinute, parsePayload, recalculateLater, resolveDay, revokeAdjustments, sameTypeRequests, timeZoneOf, todayIn } from "./request-day";

export type CheckinOutPayload = {
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  description?: string;
  // The check-out is on the next calendar day (night shift, or out after midnight).
  checkOutNextDay: boolean;
  shiftCode: string | null;
  // What the timesheet showed when the request was made, for the approver.
  recorded: { checkIn: string | null; checkOut: string | null; status: string | null };
  // The name of the reason; the rest is kept from the list as it was then (LV-40).
  reason: string | null;
  reasonId?: string;
  reasonCode?: NonNullable<CatalogItem["code"]>;
  fined?: boolean;
};

export function checkinOutPayloadOf(request: Pick<Request, "payload">): CheckinOutPayload {
  const payload = (request.payload ?? {}) as Partial<CheckinOutPayload>;
  return {
    date: payload.date ?? "",
    checkIn: payload.checkIn ?? null,
    checkOut: payload.checkOut ?? null,
    checkOutNextDay: payload.checkOutNextDay ?? false,
    shiftCode: payload.shiftCode ?? null,
    recorded: payload.recorded ?? { checkIn: null, checkOut: null, status: null },
    reason: payload.reason ?? null,
    ...(payload.reasonId ? { reasonId: payload.reasonId } : {})
  };
}

// LV-20: explanation of a missing or wrong check-in / check-out (docs/design/approval-engine.md §6).
// Approved, the times are an "explanation" adjustment the engine counts as punches of that work date.
@Injectable()
export class CheckinOutRequestHandler implements RequestTypeHandler<CheckinOutPayload>, OnModuleInit {
  readonly type = "checkin_out" as const;

  constructor(
    private readonly registry: RequestTypeRegistry,
    private readonly recalc: AttendanceRecalcService
  ) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown, context: HandlerContext & { requestId?: string }): Promise<{ payload: CheckinOutPayload; summary: RequestSummary }> {
    const input = await parsePayload(CheckinOutPayloadDto, raw, "Thông tin đơn giải trình chưa hợp lệ: cần ngày (YYYY-MM-DD), giờ vào và / hoặc giờ ra (HH:mm) và lý do.");
    const { tx, requesterId } = context;
    if (!input.checkIn && !input.checkOut) throw new BadRequestException("Hãy nhập giờ vào, giờ ra hoặc cả hai cần giải trình.");
    if (!input.reasonId && !input.reason?.trim()) throw new BadRequestException("Hãy chọn lý do checkin/out.");
    const reason = chosenItem(await catalogChoices(tx, "checkin", requesterId), input.reasonId, input.reason);
    if (!reason) throw new BadRequestException("Lý do checkin/out không có trong danh mục hoặc không còn áp dụng. Hãy chọn lại.");

    const timeZone = await timeZoneOf(tx);
    if (input.date > todayIn(timeZone)) throw new BadRequestException("Không giải trình chấm công cho ngày chưa tới.");
    // Trial 332 uses the calendar date of the punch. Resolve it before testing
    // employment, duplicates, locks and quotas. Stored requests always keep the
    // shift's work date, including when replayed by the approval engine.
    const day = await correctionDay(tx, requesterId, input);
    const dto = { ...input, date: day.date };
    if (!day.employed) throw new BadRequestException(`Ngày ${dto.date} bạn chưa (hoặc không còn) làm việc tại công ty.`);

    const checkOutNextDay = nextDayCheckOut(dto.checkIn ?? null, dto.checkOut ?? null, day.shift);
    await this.assertAvailablePunches(tx, requesterId, dto, context.requestId);
    await assertPeriodsOpen(tx, [dto.date], "đơn giải trình");

    await assertCatalogLimit(tx, "checkin", requesterId, reason, dto.date, Number(Boolean(dto.checkIn)) + Number(Boolean(dto.checkOut)), context.requestId);

    const stored = await tx.attendanceDay.findUnique({
      where: { employeeId_workDate: { employeeId: requesterId, workDate: dbDate(dto.date) } },
      select: { checkIn: true, checkOut: true, status: true }
    });
    const payload: CheckinOutPayload = {
      date: dto.date,
      checkIn: dto.checkIn ?? null,
      checkOut: dto.checkOut ?? null,
      checkOutNextDay,
      shiftCode: day.shift?.code ?? null,
      recorded: { checkIn: stored?.checkIn?.toISOString() ?? null, checkOut: stored?.checkOut?.toISOString() ?? null, status: stored?.status ?? null },
      description: dto.description?.trim() || undefined,
      reason: reason.name,
      reasonId: reason.id,
      ...(reason.code ? { reasonCode: reason.code } : {}),
      fined: reason.fined === true
    };
    const what = dto.checkIn && dto.checkOut ? "giờ vào, giờ ra" : dto.checkIn ? "giờ vào" : "giờ ra";
    return {
      payload,
      summary: { title: `Giải trình ${what}`, subType: dto.checkIn && dto.checkOut ? "both" : dto.checkIn ? "check_in" : "check_out", fromDate: dbDate(dto.date), toDate: dbDate(dto.date), quantity: null, unit: null }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [
      { key: "has_check_in", label: "Có giải trình giờ vào", kind: "boolean" },
      { key: "has_check_out", label: "Có giải trình giờ ra", kind: "boolean" }
    ];
  }

  conditionRecord(request: Request) {
    const payload = checkinOutPayloadOf(request);
    return { has_check_in: payload.checkIn !== null, has_check_out: payload.checkOut !== null };
  }

  affectedDates(request: Request) {
    return [checkinOutPayloadOf(request).date];
  }

  // A separate request may supply the other direction. A legacy record without
  // either time cannot safely be assigned to just one direction.
  private async assertAvailablePunches(
    tx: HandlerContext["tx"], requesterId: string,
    input: { date: string; checkIn?: string | null; checkOut?: string | null }, ignoreId?: string
  ) {
    const existing = await sameTypeRequests(tx, this.type, requesterId, input.date, input.date, ignoreId);
    for (const request of existing) {
      const saved = checkinOutPayloadOf(request);
      const overlap = (input.checkIn && saved.checkIn) || (input.checkOut && saved.checkOut);
      if (overlap || (!saved.checkIn && !saved.checkOut)) {
        throw new BadRequestException(`Ngày ${input.date} đã có đơn giải trình ${request.code} cho chốt này.`);
      }
    }
  }

  // Drafts can be sent concurrently. Use the same per-employee transaction
  // lock as the reason quota, even for reasons with no maximum.
  async onSubmitted(request: Request, { tx }: HandlerContext) {
    const payload = checkinOutPayloadOf(request);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"checkin-limit:" + request.requesterId}, 0))`;
    await this.assertAvailablePunches(tx, request.requesterId, payload, request.id);
    if (!payload.reasonId) return;
    const reason = chosenItem(await catalogChoices(tx, "checkin", request.requesterId), payload.reasonId, undefined);
    if (!reason) throw new BadRequestException("Lý do checkin/out không còn áp dụng. Hãy sửa đơn và chọn lại.");
    await assertCatalogLimit(tx, "checkin", request.requesterId, reason, payload.date, catalogUses("checkin", payload, reason.id), request.id);
  }

  async onApproved(request: Request, context: HandlerContext) {
    const payload = checkinOutPayloadOf(request);
    const timeZone = await timeZoneOf(context.tx);
    await context.tx.attendanceAdjustment.create({
      data: {
        employeeId: request.requesterId,
        workDate: dbDate(payload.date),
        type: "explanation",
        punchesSet: false,
        checkIn: payload.checkIn ? new Date(zonedInstant(payload.date, parseMinute(payload.checkIn), timeZone)) : null,
        checkOut: payload.checkOut ? new Date(zonedInstant(payload.date, parseMinute(payload.checkOut) + (payload.checkOutNextDay ? 1440 : 0), timeZone)) : null,
        reason: `${request.code} · Giải trình chấm công`,
        sourceRequestId: request.id,
        createdById: context.actorId ?? null
      }
    });
    recalculateLater(this.recalc, request, context, [payload.date]);
  }

  async onCancelledAfterApproval(request: Request, context: HandlerContext) {
    await revokeAdjustments(request, context);
    recalculateLater(this.recalc, request, context, [checkinOutPayloadOf(request).date]);
  }
}

async function correctionDay(tx: HandlerContext["tx"], employeeId: string, input: CheckinOutPayloadDto) {
  const current = await resolveDay(tx, employeeId, input.date);
  if (input.shiftDate === input.date && current.shift) return current;
  if (!input.checkIn && input.checkOut) {
    const out = parseMinute(input.checkOut);
    // Older clients submit the work date even on consecutive night shifts.
    // A user can explicitly choose the preceding shift using its date.
    if (!input.shiftDate && current.shift && (current.shift.endMinute <= current.shift.startMinute || out >= current.shift.startMinute)) return current;
    const previous = await resolveDay(tx, employeeId, addDays(input.date, -1));
    const shift = previous.shift;
    if (shift && shift.endMinute <= shift.startMinute && out <= shift.endMinute
        && (!input.shiftDate || input.shiftDate === previous.date)) return previous;
  }
  if (input.shiftDate) throw new BadRequestException("Ca đã chọn không khớp với ngày giờ chốt. Hãy chọn lại ca.");
  return current;
}

// A check-out not after the check-in, or on a night shift before the shift starts, is the next day.
export function nextDayCheckOut(checkIn: string | null, checkOut: string | null, shift: { startMinute: number; endMinute: number } | null) {
  if (!checkOut) return false;
  const out = parseMinute(checkOut);
  if (checkIn) return out <= parseMinute(checkIn);
  const overnight = shift !== null && shift.endMinute <= shift.startMinute;
  return overnight && out < shift!.startMinute;
}
