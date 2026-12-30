import { getCurrentSessionUserOrSignOut } from "./auth-user";
import { requestFormRulesAction, workRegimeReasonsAction } from "./request-actions";
import { getLeaveTypeOptions, getMyBalances } from "./request-api";

// RequestsController permits a linked employee to create their own requests
// even when the separate requests workspace isn't in their navigation.
export async function getAttendanceRequestOptions(month: string) {
  const actor = (await getCurrentSessionUserOrSignOut())?.account;
  if (!actor?.employeeId) return null;
  const rules = await requestFormRulesAction();
  if (!rules.ok) return null;
  const { types } = rules.data;
  const [leave, balances, regime] = await Promise.all([
    types.leave.enabled ? getLeaveTypeOptions() : null,
    types.leave.enabled ? getMyBalances(Number(month.slice(0, 4))) : null,
    types.work_regime.enabled ? workRegimeReasonsAction() : null
  ]);
  return {
    rules: rules.data,
    leaveTypes: leave?.ok ? leave.data : [],
    leaveError: leave && !leave.ok ? leave.error : undefined,
    balances: balances?.ok ? balances.data.balances : [],
    reasons: regime?.ok ? regime.data : [],
    regimeError: regime && !regime.ok ? regime.error : undefined,
    canManage:
      actor.adminRole === "system_admin" ||
      actor.effectivePermissionKeys.includes("permission.attendance-timesheets.manage")
  };
}

export type AttendanceRequestOptions = NonNullable<Awaited<ReturnType<typeof getAttendanceRequestOptions>>>;
