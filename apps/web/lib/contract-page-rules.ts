type Access = { adminRole: string; effectivePermissionKeys: string[] };
const manage = ["permission.hrm-contracts.manage", "employees.department.manage"];
const view = [...manage, "permission.hrm-contracts.view", "system.accounts.manage"];
export function contractPageAllowed(account?: Access | null, edit = false) {
  return (
    !!account &&
    (account.adminRole === "system_admin" || (edit ? manage : view).some((key) => account.effectivePermissionKeys?.includes(key)))
  );
}

// Same inclusive month rule as the contract API, including the last day of February.
export function contractEnd(start: string, months?: number | null) {
  if (!months || !/^\d{4}-\d\d-\d\d$/.test(start)) return "";
  const [year, month, day] = start.split("-").map(Number);
  const last = new Date(Date.UTC(year, month + months, 0));
  const end = day > last.getUTCDate() ? last : new Date(Date.UTC(year, month - 1 + months, day - 1));
  return end.toISOString().slice(0, 10);
}

export function contractToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

// Trial's shared file inbox is visible even when the contract module itself is restricted.
// Never request the job or reveal whether its ID exists to a viewer without contract access.
export function contractProgressMode(account?: Access | null) {
  if (!account) return "denied";
  return contractPageAllowed(account) ? "history" : "empty";
}
