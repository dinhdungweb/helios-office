// "basic" is Helios's seeded gross component. CB is the imported Trial code.
// P1 and net salary have their own columns, even when they coexist with gross.
export const grossSalaryCodes = ["basic", "cb", "salary_type_cb"];
// Settings generates luong_vi_tri when HR creates "Lương vị trí" without
// a code. Keep the existing import precedence, including an explicit zero.
const rosterSalaryCodes = ["POSITION_SALARY", "SALARY_REAL", "LUONG_VI_TRI"];
export const rosterSalaryWhere = {
  kind: "salary",
  code: { in: rosterSalaryCodes, mode: "insensitive" as const }
};
export function isGrossSalary(component: {kind:string; code?:string}) {
  return component.kind === "salary" && grossSalaryCodes.includes(component.code?.toLowerCase() ?? "");
}


// Trial 13161 displays the grade amount in salary_real but its roster
// does not match that amount. Only use explicit position salary lines.
export function rosterSalaryLines<T extends {component:{code:string}}>(lines:T[]){
  for(const code of rosterSalaryCodes){
    const matches=lines.filter(line=>line.component.code.toUpperCase()===code);
    if(matches.length)return matches;
  }
  return [];
}
