import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestSummary, type RequestTypeHandler } from "../approvals/engine/request-types";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { addDays, zonedInstant } from "../attendance/engine/zoned-time";
import { BusinessTripPayloadDto } from "./attendance-requests.dto";
import { assertCatalogLimit, catalogChoices, chosenItem } from "./request-catalogs";
import { assertPeriodsOpen, dbDate, parseMinute, parsePayload, recalculateLater, resolveDay, revokeAdjustments, sameTypeRequests, timeZoneOf } from "./request-day";

export type TripRange = { fromDate: string; toDate: string; fromTime: string | null; toTime: string | null };
// One working day of the trip: whole day, or from / to a time on the first / last day.
export type TripDay = { date: string; fromTime: string | null; toTime: string | null; shiftCode: string; templateOnly?: true };

export type BusinessTripPayload = {
  address?: string;
  tripReason?: string;
  tripReasonId?: string;
  // LV-40 "Không tính công ngày không có phân ca": such days stay on the request but earn nothing.
  skipUnassigned?: true;
  attendanceLocation?: string;
  attendanceCloseRequested?: boolean;
  ranges: TripRange[];
  days: TripDay[];
  travelType?: BusinessTripPayloadDto["travelType"];
  destination: string;
  purpose: string;
  transport: string | null;
  estimatedCost: number | null;
  charges?: BusinessTripPayloadDto["charges"];
};

export function businessTripPayloadOf(request: Pick<Request, "payload">): BusinessTripPayload {
  const payload = (request.payload ?? {}) as Partial<BusinessTripPayload>;
  return {
    ranges: payload.ranges ?? [],
    days: payload.days ?? [],
    destination: payload.destination ?? "",
    purpose: payload.purpose ?? "",
    transport: payload.transport ?? null,
    estimatedCost: payload.estimatedCost ?? null
  };
}

const MAX_DAYS = 60;

// LV-22: business trip (docs/design/approval-engine.md §6, §8). Days away count as worked: each
// working day of the trip becomes a "business_trip" adjustment, which the engine treats as time out
// on company business covering the shift (or the part after leaving / before coming back).
@Injectable()
export class BusinessTripRequestHandler implements RequestTypeHandler<BusinessTripPayload>, OnModuleInit {
  readonly type = "business_trip" as const;

  constructor(
    private readonly registry: RequestTypeRegistry,
    private readonly recalc: AttendanceRecalcService
  ) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown, context: HandlerContext & { requestId?: string }): Promise<{ payload: BusinessTripPayload; summary: RequestSummary }> {
    const dto = await parsePayload(BusinessTripPayloadDto, raw, "Thông tin đơn công tác chưa hợp lệ: cần khoảng ngày (YYYY-MM-DD) và nơi công tác.");
    const { tx, requesterId } = context;
    if (!dto.destination.trim()) throw new BadRequestException("Hãy nhập nơi công tác.");
    const charges = dto.charges?.map(({ name, amount }) => ({ name: name.trim(), amount }));
    const estimatedCost = charges ? charges.reduce((sum, { amount }) => sum + amount, 0) : dto.estimatedCost ?? null;
    if (charges?.some(({ name }) => !name)) throw new BadRequestException("Hãy nhập tên từng phụ phí công tác.");
    if (estimatedCost !== null && estimatedCost > 10_000_000_000) throw new BadRequestException("Tổng phụ phí tối đa 10 tỷ đồng.");

    const reason = chosenItem(await catalogChoices(tx, "trip", requesterId), dto.tripReasonId, dto.tripReason);
    if (dto.tripReasonId && !reason) throw new BadRequestException("Lý do công tác không còn áp dụng. Hãy chọn lại.");

    const ranges: TripRange[] = dto.ranges
      .map((range) => ({ fromDate: range.fromDate, toDate: range.toDate, fromTime: range.fromTime ?? null, toTime: range.toTime ?? null }))
      .sort((a, b) => a.fromDate.localeCompare(b.fromDate));
    for (const [index, range] of ranges.entries()) {
      if (range.toDate < range.fromDate) throw new BadRequestException(`Khoảng ${index + 1}: ngày về phải sau hoặc bằng ngày đi.`);
      if (range.fromDate === range.toDate && range.fromTime && range.toTime && parseMinute(range.toTime) <= parseMinute(range.fromTime)) {
        throw new BadRequestException(`Ngày ${range.fromDate}: giờ về phải sau giờ đi.`);
      }
      if (index > 0 && range.fromDate <= ranges[index - 1].toDate) throw new BadRequestException("Các khoảng công tác trong đơn bị trùng ngày.");
    }

    const days: TripDay[] = [];
    let calendarDays = 0;
    for (const range of ranges) {
      // Trial 562/563 accepts explicitly timed missions without a shift.
      // A mixed range retains LV-22's existing working-day semantics.
      const unassigned: TripDay[] = [];
      const countBefore = days.length;
      for (let date = range.fromDate; date <= range.toDate; date = addDays(date, 1)) {
        calendarDays += 1;
        if (calendarDays > MAX_DAYS) throw new BadRequestException(`Một đơn công tác tối đa ${MAX_DAYS} ngày.`);
        const day = await resolveDay(tx, requesterId, date);
        const interval = { date, fromTime: date === range.fromDate ? range.fromTime : null, toTime: date === range.toDate ? range.toTime : null };
        if (day.shift) days.push({ ...interval, shiftCode: day.shift.code });
        else if (day.employed && !day.holiday && !day.assignment?.shiftId && !day.shifts?.length) {
          unassigned.push({ ...interval, shiftCode: "", templateOnly: true });
        }
      }
      if (days.length === countBefore && range.fromTime && range.toTime) {
        const sameDay = range.fromDate === range.toDate;
        // Trial 135 accepts an explicit same-day interval even when a punch
        // is required. It is a marker only until there is verified attendance.
        // Trial 137 accepts the same short overnight range with mandatory punches.
        // The template loader withholds credit until attendance is verified.
        const overnight = addDays(range.fromDate, 1) === range.toDate &&
          parseMinute(range.toTime) > 0 && 1440 - parseMinute(range.fromTime) + parseMinute(range.toTime) <= 480;
        if ((sameDay && unassigned.length === 1) || (overnight && unassigned.length === 2)) days.push(...unassigned);
      }
    }
    if (days.length === 0) throw new BadRequestException("Khoảng công tác không có ngày làm việc nào (theo lịch ca).");

    const from = ranges[0].fromDate;
    const to = ranges.at(-1)!.toDate;
    for (const other of await sameTypeRequests(tx, this.type, requesterId, from, to, context.requestId)) {
      // Trial 137 ends at 03:00 on a date with a separate 08:00 trip.
      // Only relax the day guard for disjoint template-only endpoints.
      // Assigned shifts still share an adjustment and keep the old guard.
      const taken = businessTripPayloadOf(other).days;
      const clash = days.find(day => taken.some(prev => {
        if (day.date !== prev.date) return false;
        if (!day.templateOnly || !prev.templateOnly) return true;
        const disjoint = (a: TripDay, b: TripDay) =>
          a.fromTime == null && a.toTime != null && b.fromTime != null && b.toTime != null &&
          parseMinute(a.toTime) <= parseMinute(b.fromTime);
        return !(disjoint(prev, day) || disjoint(day, prev));
      }));
      if (clash) throw new BadRequestException(`Ngày ${clash.date} đã có đơn công tác ${other.code}.`);
    }
    await assertPeriodsOpen(tx, days.map((day) => day.date), "đơn công tác");
    if (reason) await assertCatalogLimit(tx, "trip", requesterId, reason, from, 1, context.requestId);

    const payload: BusinessTripPayload = {
      ...(dto.address?.trim() ? { address: dto.address.trim() } : {}),
      ...(reason ? { tripReason: reason.name, tripReasonId: reason.id, ...(reason.skipUnassigned ? { skipUnassigned: true as const } : {}) }
        : dto.tripReason?.trim() ? { tripReason: dto.tripReason.trim() } : {}),
      ...(dto.attendanceLocation?.trim() ? { attendanceLocation: dto.attendanceLocation.trim() } : {}),
      // The reason decides whether punches are required; only a trip without one says so itself.
      attendanceCloseRequested: reason ? reason.requiredPunches === true : dto.attendanceCloseRequested === true,
      ranges,
      days,
      ...(dto.travelType ? { travelType: dto.travelType } : {}),
      ...(charges ? { charges } : {}),
      destination: dto.destination.trim(),
      purpose: dto.purpose?.trim() ?? "",
      transport: dto.transport?.trim() || null,
      estimatedCost
    };
    return {
      payload,
      summary: { title: `Công tác ${payload.destination}`, subType: null, fromDate: dbDate(from), toDate: dbDate(to), quantity: days.length, unit: "day" }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [
      { key: "trip_days", label: "Số ngày công tác (ngày làm việc)", kind: "number" },
      { key: "estimated_cost", label: "Chi phí dự kiến (VND)", kind: "number" },
      { key: "destination", label: "Nơi công tác", kind: "text" }
    ];
  }

  conditionRecord(request: Request) {
    const payload = businessTripPayloadOf(request);
    return { trip_days: payload.days.length, estimated_cost: payload.estimatedCost ?? 0, destination: payload.destination };
  }

  affectedDates(request: Request) {
    return businessTripPayloadOf(request).days.map((day) => day.date);
  }

  async onSubmitted(request: Request, { tx }: HandlerContext) {
    const { tripReasonId } = (request.payload ?? {}) as Partial<BusinessTripPayload>;
    const from = businessTripPayloadOf(request).ranges[0]?.fromDate;
    if (!tripReasonId || !from) return;
    const reason = chosenItem(await catalogChoices(tx, "trip", request.requesterId), tripReasonId, undefined);
    if (!reason) throw new BadRequestException("Lý do công tác không còn áp dụng. Hãy sửa đơn và chọn lại.");
    await assertCatalogLimit(tx, "trip", request.requesterId, reason, from, 1, request.id);
  }

  async onApproved(request: Request, context: HandlerContext) {
    const payload = businessTripPayloadOf(request);
    // Template-only days use the approved request and the recalculated day.
    // Never manufacture a paid adjustment that could attach to a later shift.
    const workingDays = payload.days.filter(day => !day.templateOnly);
    if (!workingDays.length) {
      recalculateLater(this.recalc, request, context, this.affectedDates(request));
      return;
    }
    const timeZone = await timeZoneOf(context.tx);
    await context.tx.attendanceAdjustment.createMany({
      data: workingDays.map((day) => ({
        employeeId: request.requesterId,
        workDate: dbDate(day.date),
        type: "business_trip" as const,
        paid: true,
        punchesSet: false,
        // null = from the shift's start / to its end (the engine reads the shift of the day).
        checkIn: day.fromTime ? new Date(zonedInstant(day.date, parseMinute(day.fromTime), timeZone)) : null,
        checkOut: day.toTime ? new Date(zonedInstant(day.date, parseMinute(day.toTime), timeZone)) : null,
        reason: `${request.code} · Công tác ${payload.destination}`,
        sourceRequestId: request.id,
        createdById: context.actorId ?? null
      }))
    });
    recalculateLater(this.recalc, request, context, this.affectedDates(request));
  }

  async onCancelledAfterApproval(request: Request, context: HandlerContext) {
    await revokeAdjustments(request, context);
    recalculateLater(this.recalc, request, context, this.affectedDates(request));
  }
}
