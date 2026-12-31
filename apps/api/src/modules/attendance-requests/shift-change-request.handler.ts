import { ConflictException, BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestSummary, type RequestTypeHandler } from "../approvals/engine/request-types";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { ShiftChangeEntriesDto, ShiftChangePayloadDto } from "./attendance-requests.dto";
import { assertPeriodsOpen, dbDate, parsePayload, recalculateLater, resolveDay, revokeAdjustments, sameTypeRequests } from "./request-day";
import { applyShiftExchange, prepareShiftExchange, shiftSnapshot, undoShiftExchange, type ShiftExchange, type ShiftRef } from "./shift-exchange";
import { applyChangePlan, assertUnchangedShifts, needsChangePlan, replacementFor } from "./shift-change-targets";

export type ShiftChangeEntry = {
  date: string; fromShift: ShiftRef | null; toShift: ShiftRef; reason: string | null; exchange?: ShiftExchange;
  fromShifts?: ShiftRef[]; toShifts?: ShiftRef[];
};
export type ShiftChangePayload = ShiftChangeEntry & { entries?: ShiftChangeEntry[] };

export function shiftChangePayloadOf(request: Pick<Request, "payload">): ShiftChangePayload {
  const payload = (request.payload ?? {}) as Partial<ShiftChangePayload>;
  return { date: payload.date ?? "", fromShift: payload.fromShift ?? null, toShift: payload.toShift ?? { id: "", code: "", name: "" },
    fromShifts: payload.fromShifts, toShifts: payload.toShifts, reason: payload.reason ?? null, exchange: payload.exchange, entries: payload.entries };
}

// What the schedule held on the date before the approved change, kept to put it back on cancel.
type Before = { assignment: { shiftId: string | null; note: string | null } | null };

// LV-19: work another shift on a date (docs/design/approval-engine.md §6). Approved, the person's
// shift assignment for that date becomes the new shift; a "shift_swap" adjustment keeps what was
// there before. An exchange changes both slots after the colleague has confirmed.
@Injectable()
export class ShiftChangeRequestHandler implements RequestTypeHandler<ShiftChangePayload>, OnModuleInit {
  readonly type = "shift_change" as const;

  constructor(
    private readonly registry: RequestTypeRegistry,
    private readonly recalc: AttendanceRecalcService
  ) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown, context: HandlerContext & { requestId?: string }): Promise<{ payload: ShiftChangePayload; summary: RequestSummary }> {
    if (raw && typeof raw === "object" && "entries" in raw) {
      const dto = await parsePayload(ShiftChangeEntriesDto, raw, "Hãy nhập ngày và ca muốn làm cho từng dòng đổi ca.");
      if (dto.entries.some((entry) => entry.colleagueId || (entry.exchangeDate && entry.exchangeDate !== entry.date))) {
        throw new BadRequestException("Mỗi đơn hoán đổi hai ngày hoặc với đồng nghiệp gồm một cặp ca. Tạo đơn riêng cho từng cặp.");
      }
      const dates = dto.entries.map(({ date }) => date).sort();
      if (new Set(dates).size !== dates.length) throw new BadRequestException("Một ngày chỉ được đổi ca một lần trong đơn.");
      const prepared = [];
      for (const entry of dto.entries) prepared.push(await this.prepare({ ...entry, reason: dto.reason }, context));
      const entries = prepared.map(({ payload }) => payload);
      const codes = new Set(entries.flatMap(entry => (entry.toShifts ?? [entry.toShift]).map(shift => shift.code)));
      return {
        payload: { ...entries[0], entries, reason: dto.reason?.trim() || null },
        summary: { title: `Đổi ca ${entries.length} ngày`, subType: codes.size === 1 ? entries[0].toShift.code : "mixed", fromDate: dbDate(dates[0]), toDate: dbDate(dates[dates.length - 1]), quantity: entries.length, unit: "day" }
      };
    }
    const dto = await parsePayload(ShiftChangePayloadDto, raw, "Thông tin đơn đổi ca chưa hợp lệ: cần ngày (YYYY-MM-DD) và ca muốn đổi sang.");
    const { tx, requesterId } = context;
    if (dto.colleagueId || (dto.exchangeDate && dto.exchangeDate !== dto.date)) {
      if (dto.toShiftIds || dto.toShiftId) throw new BadRequestException("Khi hoán đổi, ca muốn làm được lấy từ lịch của người đổi.");
      if (!dto.exchangeDate) throw new BadRequestException("Hãy chọn ngày hoán đổi.");
      const pair = await prepareShiftExchange(context, dto.date, dto.exchangeDate, dto.colleagueId);
      const dates = [dto.date, dto.exchangeDate].sort();
      return {
        payload: { ...pair, reason: dto.reason?.trim() || null },
        summary: { title: `Đổi ca ${pair.fromShift?.code ?? "nghỉ"} ↔ ${pair.toShift.code}`, subType: pair.toShift.code, fromDate: dbDate(dates[0]), toDate: dbDate(dates[1]), quantity: null, unit: null }
      };
    }

    if (dto.toShiftIds && dto.toShiftId) throw new BadRequestException("Chỉ gửi một danh sách ca muốn làm.");
    const ids = dto.toShiftIds ?? (dto.toShiftId ? [dto.toShiftId] : []);
    if (!ids.length) throw new BadRequestException("Hãy chọn ca muốn đổi sang.");
    const day = await resolveDay(tx, requesterId, dto.date);
    if (!day.employed) throw new BadRequestException(`Ngày ${dto.date} bạn chưa (hoặc không còn) làm việc tại công ty.`);
    const scheduled = day.shifts ?? [];
    const source = dto.fromShiftId ? scheduled.find(shift => shift.id === dto.fromShiftId) : day.shift;
    if (dto.fromShiftId && !source) {
      throw new BadRequestException(`Ca cần đổi ngày ${dto.date} không khớp lịch làm việc. Hãy chọn lại ca.`);
    }
    const { targets } = await replacementFor(tx, scheduled, source?.id, ids);

    const other = (await sameTypeRequests(tx, this.type, requesterId, dto.date, dto.date, context.requestId)).find((item) => {
      const payload = shiftChangePayloadOf(item);
      return (payload.entries ?? [payload]).some((entry) => entry.date === dto.date || (entry.exchange?.employeeId === requesterId && entry.exchange.date === dto.date));
    });
    if (other) throw new BadRequestException(`Ngày ${dto.date} đã có đơn đổi ca ${other.code}.`);
    await assertPeriodsOpen(tx, [dto.date], "đơn đổi ca");

    const fromShift = source ? shiftSnapshot(source) : null;
    const toShift = targets[0];
    return {
      payload: { date: dto.date, fromShift, toShift, reason: dto.reason?.trim() || null,
        ...(scheduled.length > 1 ? { fromShifts: scheduled.map(shiftSnapshot) } : {}),
        ...(targets.length > 1 ? { toShifts: targets } : {}) },
      summary: { title: `Đổi ca ${fromShift?.code ?? "nghỉ"} → ${targets.map(shift => shift.code).join(", ")}`, subType: targets.length > 1 ? "mixed" : toShift.code, fromDate: dbDate(dto.date), toDate: dbDate(dto.date), quantity: null, unit: null }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [
      { key: "to_shift", label: "Ca đổi sang (mã)", kind: "text" },
      { key: "from_shift", label: "Ca hiện tại (mã)", kind: "text" }
    ];
  }

  conditionRecord(request: Request) {
    const payload = shiftChangePayloadOf(request);
    const entries = payload.entries ?? [payload];
    const to = [...new Set(entries.flatMap(entry => (entry.toShifts ?? [entry.toShift]).map(shift => shift.code)))];
    const from = [...new Set(entries.map(({ fromShift }) => fromShift?.code ?? null))];
    return { to_shift: to.length === 1 ? to[0] : "mixed", from_shift: from.length === 1 ? from[0] : "mixed" };
  }

  affectedDates(request: Request) {
    const payload = shiftChangePayloadOf(request);
    return [...new Set((payload.entries ?? [payload]).flatMap(({date, exchange}) => exchange ? [date, exchange.date] : [date]))];
  }

  async onApproved(request: Request, context: HandlerContext) {
    const { tx } = context;
    const payload = shiftChangePayloadOf(request);
    if (payload.entries?.length) {
      for (const entry of payload.entries) await this.onApproved({ ...request, payload: entry as unknown as Prisma.JsonObject }, context);
      return;
    }
    if (payload.exchange) {
      await applyShiftExchange(request, context, { ...payload, exchange: payload.exchange });
      recalculateLater(this.recalc, request, context, [payload.date]);
      recalculateLater(this.recalc, { ...request, requesterId: payload.exchange.employeeId }, context, [payload.exchange.date]);
      return;
    }
    await assertPeriodsOpen(tx, [payload.date], "đơn đổi ca");
    const key = { employeeId_date: { employeeId: request.requesterId, date: dbDate(payload.date) } };
    const existing = await tx.shiftAssignment.findUnique({ where: key, select: { shiftId: true, note: true } });
    const effective = await resolveDay(tx, request.requesterId, payload.date);
    if (!effective.employed) throw new BadRequestException("Ngày cần đổi nằm ngoài thời gian làm việc.");
    const scheduled = effective.shifts ?? [];
    // Legacy requests could start from a day off. A new submission must have a source shift.
    assertUnchangedShifts(payload.fromShifts ?? (payload.fromShift ? [payload.fromShift] : []), scheduled, payload.date);
    const requested = payload.toShifts ?? [payload.toShift];
    const { targets, slots } = await replacementFor(tx, scheduled, payload.fromShift?.id, requested.map(shift => shift.id));
    assertUnchangedShifts(requested, targets, payload.date);
    const before: Before = { assignment: effective.fromPlan ? null : existing };
    const note = `Đổi ca theo đơn ${request.code}`;
    if (needsChangePlan(payload)) {
      await applyChangePlan(request, context, payload.date, slots);
    } else {
      await tx.shiftAssignment.upsert({
        where: key,
        create: { employeeId: request.requesterId, date: dbDate(payload.date), shiftId: payload.toShift.id, note, createdById: context.actorId ?? null },
        update: { shiftId: payload.toShift.id, note }
      });
    }
    await tx.attendanceAdjustment.create({
      data: {
        employeeId: request.requesterId,
        workDate: dbDate(payload.date),
        type: "shift_swap",
        punchesSet: false,
        before: before as Prisma.InputJsonValue,
        reason: `${request.code} · Đổi ca ${payload.fromShift?.code ?? "nghỉ"} → ${requested.map(shift => shift.code).join(", ")}`,
        sourceRequestId: request.id,
        createdById: context.actorId ?? null
      }
    });
    recalculateLater(this.recalc, request, context, [payload.date]);
  }

  // Puts the schedule back, unless someone changed that date again since the approval.
  async onCancelledAfterApproval(request: Request, context: HandlerContext) {
    const payload = shiftChangePayloadOf(request);
    if (payload.exchange) {
      await undoShiftExchange(request, context, { ...payload, exchange: payload.exchange });
      await revokeAdjustments(request, context);
      recalculateLater(this.recalc, request, context, [payload.date]);
      recalculateLater(this.recalc, { ...request, requesterId: payload.exchange.employeeId }, context, [payload.exchange.date]);
      return;
    }
    const entries = payload.entries ?? [payload];
    const planned = entries.filter(needsChangePlan);
    if (planned.length) {
      const removed = await context.tx.shiftAssignmentPlan.updateMany({
        where: { active: true, config: { path: ["sourceRequestId"], equals: request.id } },
        data: { active: false, withdrawnAt: new Date() }
      });
      if (removed.count !== planned.length) throw new ConflictException("Lịch của đơn đổi ca đã thay đổi, không thể hoàn tác.");
    }
    for (const entry of entries) {
      if (!needsChangePlan(entry)) await this.restoreSingleShift(request, context, entry, Boolean(payload.entries));
    }
    await revokeAdjustments(request, context);
    recalculateLater(this.recalc, request, context, entries.map(({ date }) => date));
  }

  private async restoreSingleShift(request: Request, context: HandlerContext, payload: ShiftChangeEntry, strict: boolean) {
    const { tx } = context;
    const record = await tx.attendanceAdjustment.findFirst({ where: { sourceRequestId: request.id, type: "shift_swap", revokedAt: null, employeeId: request.requesterId, workDate: dbDate(payload.date) }, select: { before: true } });
    const key = { employeeId_date: { employeeId: request.requesterId, date: dbDate(payload.date) } };
    const current = await tx.shiftAssignment.findUnique({ where: key, select: { shiftId: true, note: true } });
    if (!record || current?.shiftId !== payload.toShift.id || current.note !== `Đổi ca theo đơn ${request.code}`) {
      if (strict) throw new ConflictException(`Lịch ngày ${payload.date} đã thay đổi sau khi duyệt; không thể hoàn tác đơn.`);
      return;
    }
    const previous = (record.before as Before | null)?.assignment ?? null;
    if (previous) await tx.shiftAssignment.update({ where: key, data: { shiftId: previous.shiftId, note: previous.note } });
    else await tx.shiftAssignment.delete({ where: key });
  }
}
