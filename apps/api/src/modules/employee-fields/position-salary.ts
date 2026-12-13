// "basic" is Helios's seeded gross component. CB is the imported Trial code.
// P1 and net salary have their own columns, even when they coexist with gross.
export const grossSalaryCodes = ["basic", "cb", "salary_type_cb"];
export const grossSalaryWhere = {
  kind: "salary",
  code: { in: grossSalaryCodes, mode: "insensitive" as const }
};
export function isGrossSalary(component: {kind:string; code?:string}) {
  return component.kind === "salary" && grossSalaryCodes.includes(component.code?.toLowerCase() ?? "");
}
