import type { Route } from "next";
import type { CurrentSessionUser } from "@/lib/auth-user";
import { ATTENDANCE_READ } from "@/lib/attendance-module";
import { canViewPayrollCycles, payrollCyclePath } from "@/lib/payroll-cycle";
import { canViewPersonnelBoard } from "@/lib/personnel-access";
import { REQUEST_VIEW } from "@/lib/request-api";

export type LauncherDestinations = Partial<Record<"requests" | "personnel" | "attendance" | "payroll", Route>>;

export function getLauncherDestinations(account: CurrentSessionUser["account"] | undefined): LauncherDestinations {
  if (account?.accountStatus !== "active") return {};

  const isAdmin = account.adminRole === "system_admin";
  const keys = account.effectivePermissionKeys;
  const canViewAllRequests = isAdmin || REQUEST_VIEW.some((key) => keys.includes(key));
  const canViewTimesheet = isAdmin || ATTENDANCE_READ.some((key) => keys.includes(key));

  return {
    requests: canViewAllRequests ? "/user/requests?box=all" : "/user/requests?box=mine",
    personnel: canViewPersonnelBoard(isAdmin, keys) ? "/apps/personnel/board" : undefined,
    attendance: canViewTimesheet ? "/user/attendance/timesheet" : "/user/attendance",
    payroll: canViewPayrollCycles(account) ? payrollCyclePath : undefined
  };
}
