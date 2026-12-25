import type { PrismaService } from "../../common/prisma/prisma.service";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { effectivePlanDay, planPersonSelect, planScopeContains, type PlanConfig } from "../shifts/assignment-plan";
import { loadAssignmentPlans } from "../shifts/assignment-plan-loader";
import { ATTENDANCE_SETUP_PERMISSION } from "./automatic-attendance.permissions";
import { localDate } from "./engine/zoned-time";

type Shift = { id: string; code: string; name: string; startMinute: number; endMinute: number };
type Day = { employeeId: string; workDate: Date; calculatedAt: Date; shift: Shift | null; policySnapshot: unknown };

// Resolve the link for the current viewer on demand, never store their access in a board snapshot.
export async function dayAssignmentSummary(db: PrismaService, scopes: DataScopeService, user: AuthenticatedUser, day: Day) {
  const rules = day.policySnapshot as { shiftParts?: { shiftId: string }[]; timezone?: string } | null;
  const ids = [...new Set((rules?.shiftParts ?? []).map(part => part.shiftId).filter(Boolean))];
  if (!ids.length && day.shift) ids.push(day.shift.id);
  if (!ids.length) return { shifts: [], plan: null };

  const extraIds = ids.filter(id => id !== day.shift?.id);
  const others = extraIds.length ? await db.shift.findMany({
    where: { id: { in: extraIds } }, select: { id: true, code: true, name: true, startMinute: true, endMinute: true }
  }) : [];
  const shifts = ids.flatMap(id => {
    const shift = day.shift?.id === id ? day.shift : others.find(s => s.id === id);
    return shift ? [shift] : [];
  });
  const withoutLink = { shifts, plan: null };
  if (user.account?.adminRole !== "system_admin" && !user.account?.effectivePermissionKeys?.includes(ATTENDANCE_SETUP_PERMISSION)) {
    return withoutLink;
  }
  const date = day.workDate.toISOString().slice(0, 10);
  const plans = await loadAssignmentPlans(db, date, date);
  if (!plans.length) return withoutLink;
  const [person, direct, scope] = await Promise.all([
    db.employee.findUnique({ where: { id: day.employeeId }, select: planPersonSelect }),
    db.shiftAssignment.findUnique({
      where: { employeeId_date: { employeeId: day.employeeId, date: day.workDate } }, select: { updatedAt: true }
    }),
    scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION])
  ]);
  if (!person) return withoutLink;
  const zone = rules?.timezone || "Asia/Ho_Chi_Minh";
  const match = effectivePlanDay(plans, person, date, localDate(day.calculatedAt.getTime(), zone), direct, zone);
  if (!match || match.updatedAt > day.calculatedAt || !ids.every(id => match.shiftIds.includes(id))) return withoutLink;
  const plan = plans.find(p => p.id === match.planId);
  if (!plan || (plan.config as {sourceRequestId?:string}).sourceRequestId ||
      !planScopeContains(scope, plan.scope as Parameters<typeof planScopeContains>[1])) return withoutLink;
  return { shifts, plan: { id: plan.id, title: plan.title, rotating: (plan.config as PlanConfig).category === "rotating" } };
}
