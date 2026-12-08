export function canViewPersonnelBoard(isAdmin: boolean, keys: readonly string[]) {
  return isAdmin || keys.some((key) => key.startsWith("hr.dashboard.") ||
    ["menu.hrm.dashboard", "menu.hrm.employees", "employees.department.manage", "reports.company.view"].includes(key));
}

// CORE-29: enter through profiles when readable; preserve the reports-only destination.
export function getPersonnelEntryPath(isAdmin: boolean, keys: readonly string[]) {
  if (!canViewPersonnelBoard(isAdmin, keys)) return undefined;
  const canReadProfiles = isAdmin || keys.some((key) => ["employees.department.manage", "system.accounts.manage"].includes(key));
  return canReadProfiles ? "/apps/personnel-profile-profile" : "/apps/personnel/board";
}
