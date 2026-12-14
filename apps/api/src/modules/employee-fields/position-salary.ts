// "basic" is Helios's seeded gross component. CB is the imported Trial code.
// P1 and net salary have their own columns, even when they coexist with gross.
export const grossSalaryCodes = ["basic", "cb", "salary_type_cb"];
// Trial 555/569/575: the roster does not match the gross or P1 of the
// attendance formula. Bind the roster to an explicit salary component.
export const rosterSalaryWhere = {
  kind: "salary",
  code: { equals: "POSITION_SALARY", mode: "insensitive" as const }
};
export function isGrossSalary(component: {kind:string; code?:string}) {
  return component.kind === "salary" && grossSalaryCodes.includes(component.code?.toLowerCase() ?? "");
}
