import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { shiftConsentEmployee, shiftConsentNode, shiftExchangeOf } from "../approvals/engine/shift-consent";
import type { HandlerContext } from "../approvals/engine/request-types";
import { assertPeriodsOpen, dbDate, resolveDay, type ResolvedDay, type Tx } from "./request-day";

export type ShiftRef = { id: string; code: string; name: string; startMinute?: number; endMinute?: number };
export type ShiftExchange = { date: string; employeeId: string; employeeName?: string };
type Slot = { employeeId: string; date: string; beforeId: string | null; afterId: string | null };
type Snapshot = NonNullable<ResolvedDay["assignment"]> | null;
type PairPayload = { date: string; fromShift: ShiftRef | null; toShift: ShiftRef; exchange: ShiftExchange };

export function shiftSnapshot({ id, code, name, startMinute, endMinute }: Pick<NonNullable<ResolvedDay["shift"]>, "id" | "code" | "name" | "startMinute" | "endMinute">) {
  return { id, code, name, startMinute, endMinute };
}
const reference = (shift: ResolvedDay["shift"]): ShiftRef | null => shift ? shiftSnapshot(shift) : null;
const dayOff: ShiftRef = { id: "", code: "Nghỉ", name: "Ngày nghỉ" };

export async function findShiftColleague(tx: Tx, requesterId: string, employeeId: string) {
  const requester = await tx.employee.findUnique({ where: { id: requesterId }, select: { departmentId: true } });
  if (!requester || requesterId === employeeId) throw new BadRequestException("Chọn đồng nghiệp cùng phòng ban.");
  const colleague = await tx.employee.findFirst({
    where: { id: employeeId, departmentId: requester.departmentId, status: { in: ["active", "onboarding", "offboarding"] }, userAccount: { accountStatus: "active" } },
    select: { id: true, fullName: true }
  });
  if (!colleague) throw new BadRequestException("Chỉ đổi ca với đồng nghiệp có tài khoản hoạt động trong cùng phòng ban.");
  return colleague;
}

export async function prepareShiftExchange(context: HandlerContext & { requestId?: string }, date: string, exchangeDate: string, colleagueId?: string) {
  const { tx, requesterId } = context;
  const colleague = colleagueId ? await findShiftColleague(tx, requesterId, colleagueId) : undefined;
  const employeeId = colleague?.id ?? requesterId;
  const [first, second] = await Promise.all([resolveDay(tx, requesterId, date), resolveDay(tx, employeeId, exchangeDate)]);
  if (!first.employed || !second.employed) throw new BadRequestException("Ngày đổi nằm ngoài thời gian làm việc của nhân sự.");
  if ([first, second].some(day => (day.shifts?.length ?? 0) > 1)) {
    throw new BadRequestException("Chỉ hoán đổi một cặp ca. Ngày có nhiều ca cần đổi từng ca trên lịch của mình.");
  }
  const fromShift = reference(first.shift);
  const toShift = reference(second.shift) ?? dayOff;
  if ((fromShift?.id ?? "") === toShift.id) throw new BadRequestException("Hai ngày có cùng ca. Hãy chọn ca khác để hoán đổi.");
  await assertPeriodsOpen(tx, [date, exchangeDate], "đơn đổi ca");
  const exchange: ShiftExchange = { date: exchangeDate, employeeId, ...(colleague ? { employeeName: colleague.fullName } : {}) };
  const conflicts = await tx.request.findMany({
    where: {
      id: { not: context.requestId },
      type: "shift_change", status: { in: ["pending", "approved"] },
      fromDate: { lte: dbDate(date > exchangeDate ? date : exchangeDate) },
      toDate: { gte: dbDate(date < exchangeDate ? date : exchangeDate) },
      OR: [
        { requesterId: { in: [requesterId, employeeId] } },
        ...[...new Set([requesterId, employeeId])].map((id) => ({ payload: { path: ["exchange", "employeeId"], equals: id } }))
      ]
    },
    select: { requesterId: true, type: true, payload: true, code: true }
  });
  const slots = exchangeSlots(requesterId, { date, fromShift, toShift, exchange });
  for (const request of conflicts) {
    const raw = request.payload as { date?: string; entries?: Array<{ date: string }> };
    const other = shiftExchangeOf(request);
    if (slots.some((slot) =>
      (request.requesterId === slot.employeeId && (raw.entries ?? [raw]).some((entry) => entry.date === slot.date)) ||
      (other?.employeeId === slot.employeeId && other.date === slot.date)
    )) throw new BadRequestException(`Lịch đã có đơn đổi ca ${request.code}.`);
  }
  return { date, fromShift, toShift, exchange };
}

function exchangeSlots(requesterId: string, payload: PairPayload): Slot[] {
  const first = payload.fromShift?.id ?? null;
  const second = payload.toShift.id || null;
  return [
    { employeeId: requesterId, date: payload.date, beforeId: first, afterId: second },
    { employeeId: payload.exchange.employeeId, date: payload.exchange.date, beforeId: second, afterId: first }
  ].sort((a, b) => a.employeeId.localeCompare(b.employeeId) || a.date.localeCompare(b.date));
}

export async function applyShiftExchange(request: Request, context: HandlerContext, payload: PairPayload) {
  const { tx } = context;
  const colleague = shiftConsentEmployee(request);
  if (colleague) {
    // Eligibility can change between the colleague's consent and the final approval.
    await findShiftColleague(tx, request.requesterId, colleague);
    const consent = await tx.approvalAssignee.count({ where: {
      employeeId: colleague, status: "approved", onBehalfOfId: null,
      step: { requestId: request.id, nodeId: shiftConsentNode(request.id), round: request.round, status: "approved" }
    } });
    if (!consent) throw new BadRequestException("Đồng nghiệp chưa xác nhận đổi ca.");
  }
  const slots = exchangeSlots(request.requesterId, payload);
  await assertPeriodsOpen(tx, slots.map(({ date }) => date), "đơn đổi ca");
  const note = `Hoán đổi ca theo đơn ${request.code}`;
  for (const slot of slots) {
    const { employeeId, date, beforeId, afterId } = slot;
    const day = await resolveDay(tx, employeeId, date);
    const original = employeeId === request.requesterId && date === payload.date ? payload.fromShift : payload.toShift;
    if (!day.employed || (day.shifts?.length ?? 0) > 1 || (day.shift?.id ?? null) !== beforeId ||
      (original?.startMinute != null && original.startMinute !== day.shift?.startMinute) ||
      (original?.endMinute != null && original.endMinute !== day.shift?.endMinute)) {
      throw new ConflictException("Ca đã thay đổi từ lúc lập đơn. Hãy lập lại đơn với lịch mới.");
    }
    const key = { employeeId, date: dbDate(date) };
    if (day.assignment) {
      const updated = await tx.shiftAssignment.updateMany({ where: { ...key, ...day.assignment }, data: { shiftId: afterId, note } });
      if (!updated.count) throw new ConflictException("Lịch vừa thay đổi, chưa thể đổi ca.");
    } else {
      await tx.shiftAssignment.create({ data: { ...key, shiftId: afterId, note, createdById: context.actorId ?? null } });
    }
    await tx.attendanceAdjustment.create({ data: {
      employeeId, workDate: key.date, type: "shift_swap", punchesSet: false, before: { assignment: day.assignment },
      reason: note, sourceRequestId: request.id, createdById: context.actorId ?? null
    } });
  }
}

export async function undoShiftExchange(request: Request, context: HandlerContext, payload: PairPayload) {
  const { tx } = context;
  const note = `Hoán đổi ca theo đơn ${request.code}`;
  for (const slot of exchangeSlots(request.requesterId, payload)) {
    const key = { employeeId: slot.employeeId, date: dbDate(slot.date) };
    const previous = await tx.attendanceAdjustment.findFirst({ where: {
      sourceRequestId: request.id, type: "shift_swap", revokedAt: null, employeeId: slot.employeeId, workDate: key.date
    }, select: { before: true } });
    if (!previous) throw new ConflictException("Không có dữ liệu lịch trước khi hoán đổi.");
    const assignment = (previous.before as { assignment: Snapshot } | null)?.assignment ?? null;
    const where = { ...key, shiftId: slot.afterId, note };
    const result = assignment
      ? await tx.shiftAssignment.updateMany({ where, data: assignment })
      : await tx.shiftAssignment.deleteMany({ where });
    if (!result.count) throw new ConflictException("Lịch đã được sửa sau khi duyệt. Không thể hoàn tác hai ca.");
  }
}
