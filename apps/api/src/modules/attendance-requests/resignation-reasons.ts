import type { Tx } from "./request-day";

// HR-39: the "Lý do thôi việc" a person may pick on a resignation request, as on 1Office: active
// reasons from the catalog whose scope covers them (named account, or department and position).
export async function resignationReasonChoices(tx: Tx, employeeId: string) {
  const person = await tx.employee.findUnique({ where: { id: employeeId }, select: { departmentId: true, positionId: true, userAccountId: true } });
  if (!person) return [];
  const reasons = await tx.employeeEmploymentReason.findMany({ where: { active: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { id: true, name: true, departmentIds: true, positionIds: true, accountIds: true } });
  return reasons.filter(reason =>
    (person.userAccountId && reason.accountIds.includes(person.userAccountId)) ||
    ((!reason.departmentIds.length || reason.departmentIds.includes(person.departmentId)) &&
      (!reason.positionIds.length || (person.positionId && reason.positionIds.includes(person.positionId)))))
    .map(({ id, name }) => ({ id, name }));
}
