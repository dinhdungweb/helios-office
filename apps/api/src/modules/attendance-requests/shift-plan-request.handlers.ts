import { BadRequestException, Injectable, type OnModuleInit } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsOptional, IsString, Length, Matches, MaxLength, ValidateNested } from "class-validator";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { zonedInstant } from "../attendance/engine/zoned-time";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestTypeHandler } from "../approvals/engine/request-types";
import { offsetFromStart, requiredMinutesFor, shiftLengthMinutes } from "../shifts/shift-rules";
import { validatePlan, type PlanConfig } from "../shifts/assignment-plan";
import { OvertimeRequestHandler, overtimePayloadOf, type OvertimePayload } from "./overtime-request.handler";
import { overtimePunchesRequired } from "./overtime-rules";
import { readRequestRules } from "./request-rules";
import { assertPeriodsOpen, dbDate, formatMinutes, isoDate, parsePayload, recalculateLater, resolveDay, revokeAdjustments, sameTypeRequests, timeZoneOf } from "./request-day";

class ShiftPlanRowDto {
  @IsOptional() @IsString() @MaxLength(1000) rowReason?: string;
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsString() @Length(1, 100) shiftId!: string;
}

class ShiftPlanDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => ShiftPlanRowDto)
  entries!: ShiftPlanRowDto[];

  @IsOptional() @IsString() @MaxLength(5000) reason?: string;
  @IsOptional() @IsIn(["fixed", "range"]) registrationMode?: "fixed" | "range";
  @IsOptional() @IsIn(["markdown"]) descriptionFormat?: "markdown";
  @IsOptional() @IsIn(["work", "leave"]) compensationMode?: "work" | "leave";
  @IsOptional() @IsBoolean() attendanceCloseRequested?: boolean;
}

type PlannedShift = ShiftPlanRowDto & { code: string; name: string; startMinute?: number; endMinute?: number; minutes?: number };
// LV-28 theo Trial: ô Ca của đơn đăng ký ca có thêm ba lựa chọn như form Phân ca.
const SPECIAL_SHIFTS: Record<string, string> = { off: "Nghỉ tuần", cancel: "Nghỉ thường/Hủy ca", auto: "Tự động lấy ca" };
const registrationTitle = (code: string) => `Đăng ký ca theo đơn ${code}`;
const shown = (date: string) => date.split("-").reverse().join("/");
type RegistrationPayload = { entries: PlannedShift[]; reason: string; registrationMode?: ShiftPlanDto["registrationMode"] };
type ExtensionPayload = OvertimePayload & {
  entries: PlannedShift[];
  windows: Array<{ date: string; start: number; end: number }>;
  descriptionFormat?: ShiftPlanDto["descriptionFormat"];
};

const shiftLabel = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

async function planEntries(raw: unknown, context: HandlerContext, allowSpecial = false) {
  const dto = await parsePayload(ShiftPlanDto, raw, "Hãy nhập ngày và chọn ca cho từng dòng.");
  if (!allowSpecial && dto.entries.length > 10) throw new BadRequestException("Mỗi đơn có tối đa 10 dòng.");
  const selected = new Set(dto.entries.map(({ date, shiftId }) => `${date}:${shiftId}`));
  if (selected.size !== dto.entries.length) throw new BadRequestException("Cùng một ca không được chọn hai lần trong một ngày.");
  const ids = [...new Set(dto.entries.map(({ shiftId }) => shiftId).filter((id) => !(allowSpecial && id in SPECIAL_SHIFTS)))];
  const shifts = new Map((await context.tx.shift.findMany({ where: { id: { in: ids }, status: "active" } })).map((shift) => [shift.id, shift]));
  // Ca sớm nhất đứng đầu: lịch coi ca đầu tiên là ca chính của ngày.
  const startOf = (id: string) => shifts.get(id)?.startMinute ?? -1;
  const entries = dto.entries.map(({ date, shiftId, rowReason }) => {
    if (allowSpecial && shiftId in SPECIAL_SHIFTS) {
      return { date, shiftId, ...(rowReason?.trim() ? { rowReason: rowReason.trim() } : {}), code: SPECIAL_SHIFTS[shiftId], name: SPECIAL_SHIFTS[shiftId], minutes: 0 };
    }
    const shift = shifts.get(shiftId);
    if (!shift) throw new BadRequestException("Có ca làm việc đã ngừng sử dụng hoặc không tồn tại.");
    return { date, shiftId, ...(rowReason?.trim() ? { rowReason: rowReason.trim() } : {}), code: shift.code, name: shift.name,
      ...(allowSpecial ? { startMinute: shift.startMinute, endMinute: shift.endMinute, minutes: requiredMinutesFor(shift) } : {}) };
  }).sort((a, b) => a.date.localeCompare(b.date) || startOf(a.shiftId) - startOf(b.shiftId) || a.code.localeCompare(b.code));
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
    const { entries, shifts, reason, registrationMode } = await planEntries(raw, context, true);
    const dates = [...new Set(entries.map(({ date }) => date))];
    if (dates.length > 10) throw new BadRequestException("Mỗi đơn đăng ký tối đa 10 ngày.");
    for (const date of dates) {
      const day = entries.filter((entry) => entry.date === date);
      if (day.length > 10) throw new BadRequestException(`Ngày ${shown(date)} chọn quá 10 ca.`);
      if (day.length > 1 && day.some(({ shiftId }) => shiftId in SPECIAL_SHIFTS)) {
        throw new BadRequestException("Nghỉ tuần, Nghỉ thường/Hủy ca hoặc Tự động lấy ca không được chọn cùng ca làm việc.");
      }
      // Như form Phân ca: các ca cùng ngày được nối nhau nhưng không trùng giờ (kể cả ca đêm).
      const intervals = day.flatMap(({ shiftId }) => {
        const shift = shifts.get(shiftId);
        return shift ? [{ start: shift.startMinute, end: shift.startMinute + shiftLengthMinutes(shift.startMinute, shift.endMinute) }] : [];
      }).sort((a, b) => a.start - b.start);
      if (intervals.some((value, index) => index > 0 && value.start < intervals[index - 1].end)) {
        throw new BadRequestException(`Các ca ngày ${shown(date)} bị trùng giờ làm việc.`);
      }
    }
    const span = (Date.parse(dates[dates.length - 1]) - Date.parse(dates[0])) / 86_400_000 + 1;
    if (registrationMode === "range" && span !== dates.length) throw new BadRequestException("Chọn ca cho từng ngày trong khoảng đăng ký.");
    const { tx, requesterId } = context;
    await assertPeriodsOpen(tx, dates, "đơn đăng ký ca");
    const other = await sameTypeRequests(tx, this.type, requesterId, dates[0], dates[dates.length - 1], context.requestId);
    // Trial ghi đè lịch của ngày đăng ký (có cả Nghỉ tuần, Hủy ca), nên không chặn ngày đã có ca.
    for (const date of dates) {
      const day = await resolveDay(tx, requesterId, date);
      if (!day.employed) throw new BadRequestException(`Ngày ${shown(date)} nằm ngoài thời gian làm việc.`);
      const duplicate = other.find((request) => (request.payload as unknown as RegistrationPayload).entries.some((entry) => entry.date === date));
      if (duplicate) throw new BadRequestException(`Ngày ${shown(date)} đã có đơn đăng ký ca ${duplicate.code}.`);
    }
    return {
      payload: { entries, reason, ...(registrationMode ? { registrationMode } : {}) },
      summary: { title: `Đăng ký ${entries.length} ca`, fromDate: dbDate(dates[0]), toDate: dbDate(dates[dates.length - 1]), quantity: dates.length, unit: "day" as const }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [{ key: "shift_count", label: "Số ca đăng ký", kind: "number" }];
  }

  conditionRecord(request: Request) {
    return { shift_count: (request.payload as unknown as RegistrationPayload).entries.length };
  }

  affectedDates(request: Request) {
    return [...new Set((request.payload as unknown as RegistrationPayload).entries.map(({ date }) => date))];
  }

  async onApproved(request: Request, context: HandlerContext) {
    const { tx } = context;
    const { payload } = await this.prepare(request.payload, { ...context, requestId: request.id });
    const note = registrationTitle(request.code);
    const dates = this.affectedDates(request).sort();
    // Lưu thành phân ca cá nhân theo ngày cố định: lịch đọc được nhiều ca/ngày và ba lựa chọn đặc biệt.
    const config: PlanConfig & { sourceRequestId: string } = {
      kind: "individual", category: "regular", mode: "fixed", from: dates[0], to: dates[dates.length - 1], cycle: 1, conditions: [], fileIds: [],
      rows: dates.map((date) => ({
        employeeIds: [request.requesterId], date, autoAttendance: false,
        slots: { fixed: payload.entries.filter((entry) => entry.date === date).map(({ shiftId }) => shiftId) }
      })),
      sourceRequestId: request.id
    };
    validatePlan(config);
    await tx.shiftAssignmentPlan.create({ data: {
      title: note, config: config as unknown as Prisma.InputJsonValue,
      scope: { level: "self", departmentIds: [], employeeIds: [request.requesterId] } as Prisma.InputJsonValue,
      from: dbDate(config.from), to: dbDate(config.to!), active: true, createdById: context.actorSession?.account?.id ?? request.requesterId
    } });
    await tx.attendanceAdjustment.createMany({
      data: dates.map((date) => ({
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
    await tx.shiftAssignmentPlan.updateMany({
      where: { active: true, config: { path: ["sourceRequestId"], equals: request.id } },
      data: { active: false, withdrawnAt: new Date() }
    });
    // Đơn duyệt trước LV-28 ghi thẳng vào lịch từng ngày.
    if (entries.length) await tx.shiftAssignment.deleteMany({
      where: {
        employeeId: request.requesterId,
        note: registrationTitle(request.code),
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
    const { extensionPunchMode } = await readRequestRules(context.tx);
    const computed = await this.overtime.prepare({ ranges, reason,
      attendanceCloseRequested: overtimePunchesRequired(extensionPunchMode, undefined, attendanceCloseRequested) }, context, false);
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
    return {
      payload: {
        ...computed.payload, entries, windows, minutes,
        ...(descriptionFormat && reason ? { descriptionFormat } : {}),
        ...(compensationMode === "leave" ? {
          compensatory: await this.overtime.prepareCompensatoryLeave(context.tx, workMinutes,context.requesterId)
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
