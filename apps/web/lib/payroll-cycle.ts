import type { CurrentSessionUser } from "@/lib/auth-user";
import { canManagePayroll } from "@/lib/payroll-template";

export const payrollCyclePath = "/apps/payroll/cycles";

export function canViewPayrollCycles(account: CurrentSessionUser["account"] | undefined) {
  return canManagePayroll(account) || (account?.accountStatus === "active" && account.effectivePermissionKeys.includes("permission.payroll.view"));
}

export const payrollCycleStatusLabels = {
  draft: "Nháp",
  reviewing: "Đang duyệt",
  approved: "Đã duyệt",
  published: "Đã công bố",
  locked: "Đã chốt"
};

export type PayrollCycleSummary = {
  id: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  status: keyof typeof payrollCycleStatusLabels;
  templateId: string | null;
  templateVersion: number | null;
  pinnedTemplate: { name: string; template: { code: string } } | null;
};
