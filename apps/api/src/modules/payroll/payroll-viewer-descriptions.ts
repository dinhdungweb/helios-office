import type { Prisma } from "@prisma/client";
import type { PayrollViewerRuleDto, PayrollViewerSubjectDto } from "./payroll-template-configuration";

// Called only after the caller has been authorized to manage the whole cycle.
export async function payrollViewerDescriptions(tx: Prisma.TransactionClient, rules: PayrollViewerRuleDto[]) {
  if (!rules.length) return [];
  const ids = (type: PayrollViewerSubjectDto["type"]) => [...new Set(rules.flatMap(rule => rule.subjects.filter(row => row.type === type).map(row => row.id)))];
  const [people, departments, positions, titles, groups] = await Promise.all([
    tx.employee.findMany({ where: { id: { in: ids("employee") } }, select: { id: true, fullName: true } }),
    tx.department.findMany({ where: { id: { in: ids("department") } }, select: { id: true, name: true } }),
    tx.jobPosition.findMany({ where: { id: { in: ids("position") } }, select: { id: true, name: true } }),
    tx.jobTitle.findMany({ where: { id: { in: ids("jobTitle") } }, select: { id: true, name: true } }),
    tx.permissionGroup.findMany({ where: { id: { in: ids("permissionGroup") } }, select: { id: true, name: true } })
  ]);
  const entries = { employee: people.map(row => ({ id: row.id, name: row.fullName })), department: departments,
    position: positions, jobTitle: titles, permissionGroup: groups };
  return rules.map(rule => ({ scope: rule.scope, names: rule.subjects.map(subject => entries[subject.type]?.find(row => row.id === subject.id)?.name ?? subject.id) }));
}
