// "basic" is Helios's seeded gross component. CB is the imported Trial code.
// P1 and net salary have their own columns, even when they coexist with gross.
export const grossSalaryCodes = ["basic", "cb", "salary_type_cb"];
// Trial 555/569/575: the roster does not match the gross or P1 of the
// attendance formula. Bind the roster to an explicit salary component.
export const rosterSalaryWhere = {
  kind: "salary",
  code: { in: ["POSITION_SALARY", "SALARY_REAL"], mode: "insensitive" as const }
};
export function isGrossSalary(component: {kind:string; code?:string}) {
  return component.kind === "salary" && grossSalaryCodes.includes(component.code?.toLowerCase() ?? "");
}


// Trial's numeric personnel filter is named salary_real. Treat this as an
// explicit import alias only. Do not derive a roster value from gross pay,
// a position band or the identically named MONTH formula.
export function rosterSalaryLines<T extends {component:{code:string}}>(lines:T[]){
  const primary=lines.filter(line=>line.component.code.toUpperCase()==="POSITION_SALARY");
  return primary.length?primary:lines.filter(line=>line.component.code.toUpperCase()==="SALARY_REAL");
}
