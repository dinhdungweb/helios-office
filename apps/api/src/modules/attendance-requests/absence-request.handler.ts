import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestSummary, type RequestTypeHandler } from "../approvals/engine/request-types";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { zonedInstant } from "../attendance/engine/zoned-time";
import { AbsencePayloadDto } from "./attendance-requests.dto";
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

import { validateAbsenceReasons } from "./absence-reasons";
import { ABSENCE_KIND_LABEL, type AbsenceKind } from "./absence-kinds";
export { ABSENCE_KIND_LABEL, type AbsenceKind } from "./absence-kinds";

export type AbsenceRange = { reasonId?:string; reasonName?:string; reasonVersion?:number; kind?:AbsenceKind; attendanceCloseRequested?:boolean; date: string; fromTime: string; toTime: string; minutes: number };
export type AbsencePayload = { kind: AbsenceKind; kindLabel: string; ranges: AbsenceRange[]; reason: string | null; attendanceCloseRequested?: boolean };

export function absencePayloadOf(request: Pick<Request, "payload">): AbsencePayload {
  const payload = (request.payload ?? {}) as Partial<AbsencePayload>;
  const kind = payload.kind === "company" ? "company" : "personal";
  const names = payload.ranges?.map(range=>range.reasonId && range.reasonName || ABSENCE_KIND_LABEL[range.kind??kind]);
  return { kind, kindLabel: names?.length?[...new Set(names)].join(", "):ABSENCE_KIND_LABEL[kind], ranges: payload.ranges ?? [], reason: payload.reason ?? null };
}

const windowOf = (range: Pick<AbsenceRange, "fromTime" | "toTime">) => ({ start: parseMinute(range.fromTime), end: parseMinute(range.toTime) });

// LV-17: time out during working hours (docs/design/approval-engine.md §6). Approved, each window is
// an "absence" adjustment: on company business it counts as worked, personal time out comes off the
// hours worked; lateness / leaving early inside the window is forgiven either way.
@Injectable()
export class AbsenceRequestHandler implements RequestTypeHandler<AbsencePayload>, OnModuleInit {
  readonly type = "absence" as const;

  constructor(
    private readonly registry: RequestTypeRegistry,
    private readonly recalc: AttendanceRecalcService
  ) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async prepare(raw: unknown, context: HandlerContext & { requestId?: string }): Promise<{ payload: AbsencePayload; summary: RequestSummary }> {
    const dto = await parsePayload(AbsencePayloadDto, raw, "Thông tin đơn vắng mặt chưa hợp lệ: cần loại vắng mặt và ít nhất một khoảng (ngày YYYY-MM-DD, giờ HH:mm).");
    const { tx, requesterId } = context;

    const choices=await validateAbsenceReasons(tx,requesterId,dto.ranges,context.requestId);
    const ranges:AbsenceRange[] = dto.ranges
      .map((range) => {
        const window = windowOf(range);
        if (window.end <= window.start) throw new BadRequestException(`Ngày ${range.date}: giờ kết thúc phải sau giờ bắt đầu (${range.fromTime} – ${range.toTime}).`);
        const choice=choices.find(item=>item.id===range.reasonId);
        const source=choice?{reasonId:choice.id,reasonName:choice.name,reasonVersion:choice.version,
          kind:choice.paid?"company" as const:"personal" as const,attendanceCloseRequested:choice.requiredPunches}:
          range.kind?{kind:range.kind,attendanceCloseRequested:false}:{};
        return { ...source,date: range.date, fromTime: range.fromTime, toTime: range.toTime, minutes: window.end - window.start };
      })
      .sort((a, b) => (a.date === b.date ? a.fromTime.localeCompare(b.fromTime) : a.date.localeCompare(b.date)));

    for (let index = 1; index < ranges.length; index += 1) {
      const [previous, current] = [ranges[index - 1], ranges[index]];
      if (previous.date === current.date && overlaps(windowOf(previous), windowOf(current))) {
        throw new BadRequestException(`Ngày ${current.date}: các khoảng vắng mặt trong đơn bị trùng giờ.`);
      }
    }
    for (const date of [...new Set(ranges.map((range) => range.date))]) {
      const day = await resolveDay(tx, requesterId, date);
      if (!day.shift) throw new BadRequestException(`Ngày ${date} không có ca làm việc, không cần đơn vắng mặt.`);
    }

    const from = ranges[0].date;
    const to = ranges.at(-1)!.date;
    for (const other of await sameTypeRequests(tx, this.type, requesterId, from, to, context.requestId)) {
      for (const taken of absencePayloadOf(other).ranges) {
        const clash = ranges.find((range) => range.date === taken.date && overlaps(windowOf(range), windowOf(taken)));
        if (clash) throw new BadRequestException(`Ngày ${clash.date} từ ${taken.fromTime} đến ${taken.toTime} đã có đơn vắng mặt ${other.code}.`);
      }
    }
    await assertPeriodsOpen(tx, ranges.map((range) => range.date), "đơn vắng mặt");

    const minutes = ranges.reduce((sum, range) => sum + range.minutes, 0);
    const kind=ranges.every(row=>(row.kind??dto.kind)==="company")?"company":"personal";
    const kindLabel=[...new Set(ranges.map(row=>row.reasonName??ABSENCE_KIND_LABEL[row.kind??dto.kind]))].join(", ");
    const payload: AbsencePayload = { attendanceCloseRequested: ranges.some(row=>row.attendanceCloseRequested??dto.attendanceCloseRequested), kind, kindLabel, ranges, reason: dto.reason?.trim() || null };
    return {
      payload,
      summary: {
        title: `Vắng mặt · ${kindLabel.slice(0,140).toLocaleLowerCase("vi")} (${formatMinutes(minutes)})`,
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
      { key: "hours", label: "Số giờ vắng mặt", kind: "number" },
      { key: "absence_kind", label: "Loại vắng mặt (company / personal)", kind: "text" }
    ];
  }

  conditionRecord(request: Request) {
    const payload = absencePayloadOf(request);
    return { hours: Math.round((payload.ranges.reduce((sum, range) => sum + range.minutes, 0) / 60) * 100) / 100, absence_kind: payload.kind };
  }

  affectedDates(request: Request) {
    return [...new Set(absencePayloadOf(request).ranges.map((range) => range.date))];
  }

  async onSubmitted(request:Request, context:HandlerContext) {
    await validateAbsenceReasons(context.tx,request.requesterId,absencePayloadOf(request).ranges,request.id);
  }

  async onApproved(request: Request, context: HandlerContext) {
    const payload = absencePayloadOf(request);
    const timeZone = await timeZoneOf(context.tx);
    await context.tx.attendanceAdjustment.createMany({
      data: payload.ranges.map((range) => ({
        employeeId: request.requesterId,
        workDate: dbDate(range.date),
        type: "absence" as const,
        paid: (range.kind??payload.kind) === "company",
        ...(range.attendanceCloseRequested===undefined?{}:{before:{attendanceCloseRequested:range.attendanceCloseRequested}}),
        punchesSet: false,
        checkIn: new Date(zonedInstant(range.date, parseMinute(range.fromTime), timeZone)),
        checkOut: new Date(zonedInstant(range.date, parseMinute(range.toTime), timeZone)),
        reason: `${request.code} · Vắng mặt ${(range.reasonName??ABSENCE_KIND_LABEL[range.kind??payload.kind]).toLocaleLowerCase("vi")}`,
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
