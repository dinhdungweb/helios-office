export function canViewPersonnelBoard(isAdmin: boolean, keys: readonly string[]) {
  return isAdmin || keys.some((key) => key.startsWith("hr.dashboard.") ||
    ["menu.hrm.dashboard", "menu.hrm.employees", "employees.department.manage", "reports.company.view"].includes(key));
}
