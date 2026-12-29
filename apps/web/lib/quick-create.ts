// CORE-29: creation belongs to the current workspace, independently of sidebar preferences.
export type QuickCreateContext = "personal" | "requests" | "personnel" | "attendance" | "payroll" | "admin";

type QuickCreateAccount = {
  accountStatus: string;
  adminRole: string;
  effectivePermissionKeys: readonly string[];
};

const actions = {
  requests: { contexts: ["personal", "requests"], permissions: [] },
  "hcns-employees": { contexts: ["personnel"], permissions: ["employees.department.manage"] },
  "hcns-contracts": { contexts: ["personnel"], permissions: ["permission.hrm-contracts.manage", "employees.department.manage"] },
  "hcns-decisions": { contexts: ["personnel"], permissions: ["employees.department.manage"] },
  "attendance-template": { contexts: ["attendance"], permissions: ["permission.attendance-timesheets.manage"] },
  "attendance-automatic": { contexts: ["attendance"], permissions: ["permission.attendance-timesheets.manage"] },
  "attendance-shift-assignment": { contexts: ["attendance"], permissions: ["permission.attendance-timesheets.manage"] },
  "attendance-machine": { contexts: ["attendance"], permissions: ["attendance.device.manage"] },
  "payroll-template": { contexts: ["payroll"], permissions: ["permission.payroll.manage"] },
  "payroll-product": { contexts: ["payroll"], permissions: ["permission.payroll.manage"] }
} satisfies Record<string, { contexts: QuickCreateContext[]; permissions: string[] }>;

export function getQuickCreateMenuKeys(context: QuickCreateContext, account: QuickCreateAccount | null | undefined, requestedKeys?: readonly string[]): string[] {
  if (account?.accountStatus !== "active") return [];
  const allowed = Object.entries(actions).filter(([, rule]) =>
    (rule.contexts as readonly QuickCreateContext[]).includes(context) &&
    (rule.permissions.length === 0 || account.adminRole === "system_admin" || rule.permissions.some((key) => account.effectivePermissionKeys.includes(key)))
  ).map(([key]) => key);
  // A page may narrow the menu (including hiding it), but cannot grant unrelated actions.
  return requestedKeys === undefined ? allowed : [...new Set(requestedKeys)].filter((key) => allowed.includes(key));
}
