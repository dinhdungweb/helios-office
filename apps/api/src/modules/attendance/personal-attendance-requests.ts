import type { PrismaService } from "../../common/prisma/prisma.service";
import { isCalendarRequest } from "../approvals/engine/attendance-revision";

// Leave has its own configured symbols. For all other calendar requests, the
// active adjustment determines the date, and the approved request determines
// the kind (both overtime and an extra shift use an overtime adjustment).
export async function loadPersonalRequestTypes(prisma: PrismaService, employeeId: string, from: Date, to: Date) {
  const byDay = new Map<string, { types: Set<string>; ranges: { from: string; to: string }[] }>();
  const adjustments = await prisma.attendanceAdjustment.findMany({
    where: {
      employeeId, workDate: { gte: from, lte: to }, revokedAt: null,
      sourceRequestId: { not: null }, type: { notIn: ["manual", "leave"] }
    },
    select: { workDate: true, sourceRequestId: true, checkIn: true, checkOut: true }
  });
  const ids = [...new Set(adjustments.flatMap(row => row.sourceRequestId ? [row.sourceRequestId] : []))];
  if (!ids.length) return byDay;
  const requests = await prisma.request.findMany({
    where: { id: { in: ids }, requesterId: employeeId, status: "approved" },
    select: { id: true, type: true }
  });
  const types = new Map(requests.map(request => [request.id, request.type]));
  for (const { workDate, sourceRequestId, checkIn, checkOut } of adjustments) {
    const type = sourceRequestId && types.get(sourceRequestId);
    if (!type || type === "leave" || !isCalendarRequest(type)) continue;
    const date = workDate.toISOString().slice(0, 10);
    const daily = byDay.get(date) ?? { types: new Set<string>(), ranges: [] as { from: string; to: string }[] };
    daily.types.add(type);
    if (checkIn && checkOut && ["absence", "business_trip", "overtime", "shift_extension"].includes(type)) {
      daily.ranges.push({ from: checkIn.toISOString(), to: checkOut.toISOString() });
    }
    byDay.set(date, daily);
  }
  return byDay;
}
