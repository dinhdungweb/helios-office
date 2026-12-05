import { BadRequestException, Injectable, type OnModuleInit } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { IsBoolean, IsDateString, IsInt, IsString, Matches, Max, Min, MinLength, MaxLength } from "class-validator";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestTypeHandler } from "../approvals/engine/request-types";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { datesBetween } from "../shifts/shift-resolver";
import { assertPeriodsOpen, dbDate, parsePayload, recalculateLater, resolveDay, revokeAdjustments, sameTypeRequests } from "./request-day";
import { getWorkRegimeReasons } from "./work-regime-reasons";

const isoDay = /^\d{4}-\d{2}-\d{2}$/;

class WorkRegimeDto {
  @IsString() @MinLength(1) @MaxLength(40) reasonCode!: string;
  @IsString() @MinLength(1) @MaxLength(5000) reason!: string;
  @IsDateString({ strict: true }) @Matches(isoDay) fromDate!: string;
  @IsDateString({ strict: true }) @Matches(isoDay) toDate!: string;
  @IsBoolean() flexible!: boolean;
  @IsInt() @Min(0) @Max(720) late!: number;
  @IsInt() @Min(0) @Max(720) early!: number;
  @IsInt() @Min(0) @Max(720) total!: number;
}

type WorkRegimePayload = WorkRegimeDto & { reasonLabel: string; days: string[] };

@Injectable()
export class WorkRegimeRequestHandler implements RequestTypeHandler<WorkRegimePayload>, OnModuleInit {
  readonly type = "work_regime" as const;

  constructor(private readonly registry: RequestTypeRegistry, private readonly recalc: AttendanceRecalcService) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown, context: HandlerContext & { requestId?: string }) {
    const dto = await parsePayload(WorkRegimeDto, raw, "Hãy chọn lý do, khoảng ngày và thời lượng làm theo chế độ.");
    const reason = (await getWorkRegimeReasons(context.tx)).find(({ code }) => code === dto.reasonCode);
    if (!reason || !dto.reason.trim()) throw new BadRequestException("Chọn lý do đang dùng và nhập mô tả.");
    const duration = dto.flexible ? dto.total : dto.late + dto.early;
    if (!duration || duration > reason.total || (!dto.flexible && (dto.late > reason.late || dto.early > reason.early))) {
      throw new BadRequestException(`Thời lượng phải nằm trong hạn mức lý do: muộn ${reason.late}, sớm ${reason.early}, tổng ${reason.total} phút.`);
    }
    const length = (dbDate(dto.toDate).getTime() - dbDate(dto.fromDate).getTime()) / 86_400_000;
    if (length < 0 || length >= 93) throw new BadRequestException("Chọn khoảng ngày hợp lệ, tối đa 93 ngày.");
    const days: string[] = [];
    for (const date of datesBetween(dto.fromDate, dto.toDate)) {
      if ((await resolveDay(context.tx, context.requesterId, date)).shift?.type === "fixed") days.push(date);
    }
    if (!days.length) throw new BadRequestException("Khoảng ngày này không có ca cố định để áp dụng chế độ.");
    await assertPeriodsOpen(context.tx, days, "đơn làm theo chế độ");
    const other = await sameTypeRequests(context.tx, this.type, context.requesterId, dto.fromDate, dto.toDate, context.requestId);
    const requested = new Set(days);
    if (other.some(({ payload }) => (payload as unknown as WorkRegimePayload).days.some((date) => requested.has(date)))) {
      throw new BadRequestException("Đã có đơn làm theo chế độ ở một ngày trong khoảng đã chọn.");
    }
    const payload: WorkRegimePayload = { ...dto, late: dto.flexible ? 0 : dto.late, early: dto.flexible ? 0 : dto.early, total: duration, reason: dto.reason.trim(), reasonLabel: reason.label, days };
    return {
      payload,
      summary: { title: `Làm theo chế độ · ${reason.label}`, subType: reason.code, fromDate: dbDate(days[0]), toDate: dbDate(days[days.length - 1]), quantity: days.length, unit: "day" as const }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [
      { key: "duration_minutes", label: "Thời lượng mỗi ngày (phút)", kind: "number" },
      { key: "reason_code", label: "Mã lý do", kind: "text" }
    ];
  }

  conditionRecord(request: Request) {
    const payload = request.payload as unknown as WorkRegimePayload;
    return { duration_minutes: payload.total, reason_code: payload.reasonCode };
  }

  affectedDates(request: Request) {
    return (request.payload as unknown as WorkRegimePayload).days;
  }

  async onApproved(request: Request, context: HandlerContext) {
    const { payload } = await this.prepare(request.payload, { ...context, requestId: request.id });
    await context.tx.attendanceAdjustment.createMany({
      data: payload.days.map((date) => ({
        employeeId: request.requesterId, workDate: dbDate(date), type: "work_regime", sourceRequestId: request.id,
        reason: `${request.code} · ${payload.reasonLabel}`, createdById: context.actorId ?? null,
        before: { late: payload.late, early: payload.early, flexible: payload.flexible, total: payload.total }
      }))
    });
    recalculateLater(this.recalc, request, context, payload.days);
  }

  async onCancelledAfterApproval(request: Request, context: HandlerContext) {
    await revokeAdjustments(request, context);
    recalculateLater(this.recalc, request, context, this.affectedDates(request));
  }
}
