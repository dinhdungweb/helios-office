import { BadRequestException, Injectable, type OnModuleInit } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsOptional, IsString, Length, Matches, MaxLength, ValidateNested } from "class-validator";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { zonedInstant } from "../attendance/engine/zoned-time";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestTypeHandler } from "../approvals/engine/request-types";
import { offsetFromStart, requiredMinutesFor, shiftLengthMinutes } from "../shifts/shift-rules";
import { OvertimeRequestHandler, overtimePayloadOf, type OvertimePayload } from "./overtime-request.handler";
import { assertOvertimeLimits } from "./overtime-limits";
import { assertPeriodsOpen, dbDate, formatMinutes, isoDate, parsePayload, recalculateLater, resolveDay, revokeAdjustments, sameTypeRequests, timeZoneOf } from "./request-day";

class ShiftPlanRowDto {
  @IsOptional() @IsString() @MaxLength(1000) rowReason?: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsString() @Length(1, 100) shiftId!: string;
}

class ShiftPlanDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => ShiftPlanRowDto)
  entries!: ShiftPlanRowDto[];

  @IsOptional() @IsString() @MaxLength(5000) reason?: string;
  @IsOptional() @IsIn(["fixed", "range"]) registrationMode?: "fixed" | "range";
  @IsOptional() @IsIn(["markdown"]) descriptionFormat?: "markdown";
  @IsOptional() @IsIn(["work", "leave"]) compensationMode?: "work" | "leave";
  @IsOptional() @IsBoolean() attendanceCloseRequested?: boolean;
}

type PlannedShift = ShiftPlanRowDto & { code: string; name: string };
type RegistrationPayload = { entries: PlannedShift[]; reason: string; registrationMode?: ShiftPlanDto["registrationMode"] };
type ExtensionPayload = OvertimePayload & {
  entries: PlannedShift[];
  windows: Array<{ date: string; start: number; end: number }>;
  descriptionFormat?: ShiftPlanDto["descriptionFormat"];
};

const shiftLabel = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

async function planEntries(raw: unknown, context: HandlerContext) {
  const dto = await parsePayload(ShiftPlanDto, raw, "Hãy nhập ngày và chọn ca cho từng dòng.");
  const selected = new Set(dto.entries.map(({ date, shiftId }) => `${date}:${shiftId}`));
  if (selected.size !== dto.entries.length) throw new BadRequestException("Cùng một ca không được chọn hai lần trong một ngày.");
  const ids = [...new Set(dto.entries.map(({ shiftId }) => shiftId))];
  const shifts = new Map((await context.tx.shift.findMany({ where: { id: { in: ids }, status: "active" } })).map((shift) => [shift.id, shift]));
  const entries = dto.entries.map(({ date, shiftId, rowReason }) => {
    const shift = shifts.get(shiftId);
    if (!shift) throw new BadRequestException("Có ca làm việc đã ngừng sử dụng hoặc không tồn tại.");
    return { date, shiftId, ...(rowReason?.trim() ? { rowReason: rowReason.trim() } : {}), code: shift.code, name: shift.name };
  }).sort((a, b) => a.date.localeCompare(b.date) || a.code.localeCompare(b.code));
  return { entries, shifts, reason: dto.reason?.trim() ?? "", registrationMode: dto.registrationMode, descriptionFormat: dto.descriptionFormat,
    compensationMode: dto.compensationMode, attendanceCloseRequested: dto.attendanceCloseRequested };
}

@Injectable()
export class ShiftRegistrationRequestHandler implements RequestTypeHandler<RegistrationPayload>, OnModuleInit {
  readonly type = "shift_registration" as const;

  constructor(private readonly registry: RequestTypeRegistry, private readonly recalc: AttendanceRecalcService) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown, context: HandlerContext & { requestId?: string }) {
    const { entries, reason, registrationMode } = await planEntries(raw, context);
    if (!reason) throw new BadRequestException("Hãy nhập mô tả đăng ký ca.");
    const dates = entries.map(({ date }) => date);
    if (new Set(dates).size !== dates.length) throw new BadRequestException("Lịch chính chỉ cho đăng ký một ca trong mỗi ngày.");
    const span = (Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 86_400_000 + 1;
    if (registrationMode === "range" && span !== dates.length) throw new BadRequestException("Chọn ca cho từng ngày trong khoảng đăng ký.");
    const { tx, requesterId } = context;
    await assertPeriodsOpen(tx, dates, "đơn đăng ký ca");
    const other = await sameTypeRequests(tx, this.type, requesterId, dates[0], dates[dates.length - 1], context.requestId);
    for (const entry of entries) {
      const day = await resolveDay(tx, requesterId, entry.date);
      if (!day.employed) throw new BadRequestException(`Ngày ${entry.date} nằm ngoài thời gian làm việc.`);
      if (day.shift || day.assignment) throw new BadRequestException(`Ngày ${entry.date} đã có lịch. Dùng đơn đổi ca hoặc tăng ca.`);
      if (other.some((request) => (request.payload as unknown as RegistrationPayload).entries.some(({ date }) => entry.date === date))) {
        throw new BadRequestException(`Ngày ${entry.date} đã có đơn đăng ký ca.`);
      }
    }
    return {
      payload: { entries, reason, ...(registrationMode ? { registrationMode } : {}) },
      summary: { title: `Đăng ký ${entries.length} ca`, fromDate: dbDate(dates[0]), toDate: dbDate(dates[dates.length - 1]), quantity: entries.length, unit: "day" as const }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [{ key: "shift_count", label: "Số ca đăng ký", kind: "number" }];
  }

  conditionRecord(request: Request) {
    return { shift_count: this.affectedDates(request).length };
  }

  affectedDates(request: Request) {
    return (request.payload as unknown as RegistrationPayload).entries.map(({ date }) => date);
  }

  async onApproved(request: Request, context: HandlerContext) {
    const { tx } = context;
    const { payload } = await this.prepare(request.payload, { ...context, requestId: request.id });
    const note = `Đăng ký ca theo đơn ${request.code}`;
    await tx.shiftAssignment.createMany({
      data: payload.entries.map(({ date, shiftId }) => ({
        employeeId: request.requesterId, date: dbDate(date), shiftId, note, createdById: context.actorId ?? null
      }))
    });
    await tx.attendanceAdjustment.createMany({
      data: payload.entries.map(({ date }) => ({
        employeeId: request.requesterId, workDate: dbDate(date), type: "shift_swap", reason: note,
        sourceRequestId: request.id, createdById: context.actorId ?? null
      }))
    });
    recalculateLater(this.recalc, request, context, this.affectedDates(request));
  }

  async onCancelledAfterApproval(request: Request, context: HandlerContext) {
    const { tx } = context;
    const adjustmentDates = await tx.attendanceAdjustment.findMany({
      where: { sourceRequestId: request.id, type: "shift_swap", revokedAt: null }, select: { workDate: true }
    });
    const applied = new Set(adjustmentDates.map(({ workDate }) => isoDate(workDate)));
    const entries = (request.payload as unknown as RegistrationPayload).entries.filter(({ date }) => applied.has(date));
    await tx.shiftAssignment.deleteMany({
      where: {
        employeeId: request.requesterId,
        note: `Đăng ký ca theo đơn ${request.code}`,
        OR: entries.map(({ date, shiftId }) => ({ date: dbDate(date), shiftId }))
      }
    });
    await revokeAdjustments(request, context);
    recalculateLater(this.recalc, request, context, this.affectedDates(request));
  }
}

@Injectable()
export class ShiftExtensionRequestHandler implements RequestTypeHandler<ExtensionPayload>, OnModuleInit {
  readonly type = "shift_extension" as const;

  constructor(private readonly registry: RequestTypeRegistry, private readonly overtime: OvertimeRequestHandler, private readonly recalc: AttendanceRecalcService) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown, context: HandlerContext & { requestId?: string }) {
    const { entries, shifts, reason, descriptionFormat, compensationMode, attendanceCloseRequested } = await planEntries(raw, context);
    const ranges = entries.map(({ date, shiftId }) => {
      const shift = shifts.get(shiftId)!;
      if (shift.type === "flexible") throw new BadRequestException(`Ca ${shift.code} cần có giờ cố định để tính tăng ca.`);
      return { date, fromTime: shiftLabel(shift.startMinute), toTime: shiftLabel(shift.endMinute) };
    });
    const computed = await this.overtime.prepare({ ranges, reason, attendanceCloseRequested }, context, false);
    const minutes = entries.reduce((sum, { shiftId }) => sum + requiredMinutesFor(shifts.get(shiftId)!), 0);
    const windows = entries.flatMap(({ date, shiftId }) => {
      const shift = shifts.get(shiftId)!;
      const start = shift.startMinute;
      const end = start + shiftLengthMinutes(start, shift.endMinute);
      if (shift.breakStartMinute === null || shift.breakEndMinute === null) return [{ date, start, end }];
      const breakStart = start + offsetFromStart(start, shift.breakStartMinute);
      const breakEnd = start + offsetFromStart(start, shift.breakEndMinute);
      return [{ date, start, end: breakStart }, { date, start: breakEnd, end }].filter((window) => window.start < window.end);
    });
    const workMinutes = windows.map(({ date, start, end }) => ({ date, minutes: end - start }));
    await assertOvertimeLimits(context.tx, context.requesterId, workMinutes, context.requestId);
    return {
      payload: {
        ...computed.payload, entries, windows, minutes,
        ...(descriptionFormat && reason ? { descriptionFormat } : {}),
        ...(compensationMode === "leave" ? {
          compensatory: await this.overtime.prepareCompensatoryLeave(context.tx, workMinutes)
        } : {})
      },
      summary: { ...computed.summary, title: `Tăng ca (${formatMinutes(minutes)})`, quantity: Math.round((minutes / 60) * 100) / 100 }
    };
  }

  conditionFields() {
    return this.overtime.conditionFields();
  }

  conditionRecord(request: Request) {
    return this.overtime.conditionRecord(request);
  }

  affectedDates(request: Request) {
    return this.overtime.affectedDates(request);
  }

  async onSubmitted(request: Request, context: HandlerContext) {
    await this.overtime.onSubmitted(request, context);
  }

  async onApproved(request: Request, context: HandlerContext) {
    const { tx } = context;
    const timezone = await timeZoneOf(tx);
    const payload = request.payload as unknown as ExtensionPayload;
    await this.overtime.creditCompensatoryLeave(request, context);
    await tx.attendanceAdjustment.createMany({
      data: payload.windows.map(({ date, start, end }): Prisma.AttendanceAdjustmentCreateManyInput => ({
        employeeId: request.requesterId, workDate: dbDate(date), type: "overtime", sourceRequestId: request.id,
        ...(payload.compensatory ? { paid: false } : {}),
        checkIn: new Date(zonedInstant(date, start, timezone)), checkOut: new Date(zonedInstant(date, end, timezone)),
        reason: `${request.code} · ${overtimePayloadOf(request).kindLabel}`, createdById: context.actorId ?? null
      }))
    });
    recalculateLater(this.recalc, request, context, this.affectedDates(request));
  }

  async onCancelledAfterApproval(request: Request, context: HandlerContext) {
    await this.overtime.onCancelledAfterApproval(request, context);
  }
}
