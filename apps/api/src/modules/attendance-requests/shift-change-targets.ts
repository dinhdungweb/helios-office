import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import type { HandlerContext } from "../approvals/engine/request-types";
import { validatePlan, type PlanConfig } from "../shifts/assignment-plan";
import { shiftLengthMinutes } from "../shifts/shift-rules";
import { dbDate, type DayShift, type Tx } from "./request-day";
import { shiftSnapshot, type ShiftRef } from "./shift-exchange";
import type { ShiftChangeEntry } from "./shift-change-request.handler";

const dayOptions = new Map([["off", "Nghỉ tuần"], ["cancel", "Nghỉ thường/Hủy ca"], ["auto", "Tự động lấy ca"]]);

export function needsChangePlan(entry: ShiftChangeEntry) {
  return Boolean(entry.fromShifts?.length || entry.toShifts?.length || dayOptions.has(entry.toShift.id));
}

// Only the selected slot changes. Keep any other shifts, including when changing the second slot.
export async function replacementFor(tx: Tx, scheduled: DayShift[], sourceId: string | undefined, ids: string[]) {
  const remaining = scheduled.filter(shift => shift.id !== sourceId);
  if (ids.some(id => dayOptions.has(id))) {
    if (ids.length !== 1 || remaining.length) {
      throw new BadRequestException("Nghỉ tuần, Hủy ca hoặc Tự động lấy ca phải áp dụng riêng cho cả ngày.");
    }
    const name = dayOptions.get(ids[0])!;
    return { targets: [{ id: ids[0], code: name, name }] as ShiftRef[], slots: ids };
  }
  const selected = await tx.shift.findMany({
    where: { id: { in: ids }, status: "active" },
    select: { id: true, code: true, name: true, startMinute: true, endMinute: true }
  });
  if (!ids.length || selected.length !== ids.length) throw new BadRequestException("Ca muốn đổi sang không tồn tại hoặc đã ngừng sử dụng.");
  if (ids.length === 1 && ids[0] === sourceId) throw new BadRequestException(`Ngày này bạn đã làm ca ${selected[0].code}.`);
  const ordered = [...remaining, ...selected].sort((a, b) => a.startMinute - b.startMinute);
  if (ordered.length > 10) throw new BadRequestException("Mỗi ngày chọn tối đa 10 ca.");
  for (let i = 1; i < ordered.length; i++) {
    const previous = ordered[i - 1];
    if (previous.startMinute + shiftLengthMinutes(previous.startMinute, previous.endMinute) > ordered[i].startMinute) {
      throw new BadRequestException("Các ca sau khi đổi bị trùng giờ làm việc.");
    }
  }
  return { targets: ordered.filter(shift => ids.includes(shift.id)).map(shiftSnapshot), slots: ordered.map(shift => shift.id) };
}

export function assertUnchangedShifts(snapshot: ShiftRef[], current: ShiftRef[], date: string) {
  if (snapshot.length !== current.length || snapshot.some(before => !current.some(now =>
    before.id === now.id && (before.startMinute === undefined || before.startMinute === now.startMinute) &&
    (before.endMinute === undefined || before.endMinute === now.endMinute)
  ))) throw new ConflictException(`Lịch làm việc ngày ${date} đã thay đổi. Hãy kiểm tra lại ca trước khi duyệt.`);
}

// A one-day plan overlays the old schedule. Removing this request's overlay on cancellation
// leaves later HR edits, unrelated plans and any original direct assignment intact.
export async function applyChangePlan(request: Request, context: HandlerContext, date: string, slots: string[]) {
  const config: PlanConfig & { sourceRequestId: string } = {
    kind: "individual", category: "regular", mode: "fixed", from: date, to: date, cycle: 1,
    conditions: [], fileIds: [], sourceRequestId: request.id,
    rows: [{ employeeIds: [request.requesterId], date, slots: { fixed: slots } }]
  };
  validatePlan(config);
  await context.tx.shiftAssignmentPlan.create({ data: {
    title: `Đổi ca theo đơn ${request.code}`, config: config as unknown as Prisma.InputJsonValue,
    scope: { level: "self", departmentIds: [], employeeIds: [request.requesterId] },
    from: dbDate(date), to: dbDate(date), active: true,
    createdById: context.actorSession?.account?.id ?? request.requesterId
  } });
}
