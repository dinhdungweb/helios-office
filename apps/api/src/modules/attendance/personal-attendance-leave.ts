import type { PrismaService } from "../../common/prisma/prisma.service";
import { leaveSymbol } from "../leave/leave-symbol";

export type PersonalAttendanceLeave = { code: string; name: string; paid: boolean; units: number; symbol: string };

function requestFields(payload: unknown): Record<string, unknown> {
  return payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : {};
}

// ONL is a configured leave/request kind, never a description or a guess based on punches.
function symbolOf(code: string, name: string, paid: boolean, symbol: string) {
  if (["online", "onl", "work_online", "remote_work"].includes(code.toLowerCase()) ||
      ["xin làm online", "làm online", "làm việc online"].includes(name.trim().toLocaleLowerCase("vi"))) return "ONL";
  if (!paid) return "KL";
  return symbol;
}

/** Only the employee's active, approved request adjustments; never return private reasons or request payload. */
export async function loadPersonalAttendanceLeave(prisma: PrismaService, employeeId: string, from: Date, to: Date) {
  const adjustments = await prisma.attendanceAdjustment.findMany({
    where: { employeeId, workDate: { gte: from, lte: to }, type: "leave", revokedAt: null, sourceRequestId: { not: null } },
    select: { workDate: true, workUnits: true, paid: true, sourceRequestId: true },
  });
  const ids = [...new Set(adjustments.flatMap(a => a.sourceRequestId ? [a.sourceRequestId] : []))];
  const byDay = new Map<string, PersonalAttendanceLeave[]>();
  if (!ids.length) return byDay;
  const requests = await prisma.request.findMany({
    where: { id: { in: ids }, requesterId: employeeId, status: "approved", type: "leave" },
    select: { id: true, subType: true, payload: true },
  });
  const types = new Map((await prisma.leaveType.findMany({ select: { code: true, symbol: true } })).map(type => [type.code, type]));
  const approved = new Map(requests.map(r => [r.id, r]));
  for (const adjustment of adjustments) {
    const request = adjustment.sourceRequestId ? approved.get(adjustment.sourceRequestId) : undefined;
    const units = Number(adjustment.workUnits);
    if (!request || !Number.isFinite(units) || units <= 0) continue;
    const payload = requestFields(request.payload);
    const code = typeof payload.leaveTypeCode === "string" && payload.leaveTypeCode ? payload.leaveTypeCode : request.subType || (adjustment.paid ? "paid" : "unpaid");
    const paid = adjustment.paid === true;
    const name = typeof payload.leaveTypeName === "string" && payload.leaveTypeName ? payload.leaveTypeName : paid ? "Nghỉ có lương" : "Nghỉ không lương";
    const date = adjustment.workDate.toISOString().slice(0, 10);
    const entries = byDay.get(date) ?? [];
    const existing = entries.find(entry => entry.code === code && entry.paid === paid);
    if (existing) existing.units = Math.round((existing.units + units) * 100) / 100;
    else entries.push({ code, name, paid, units, symbol: symbolOf(code, name, paid, leaveSymbol(types.get(code) ?? { code })) });
    byDay.set(date, entries);
  }
  return byDay;
}
