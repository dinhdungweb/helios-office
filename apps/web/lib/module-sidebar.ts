import type { Route } from "next";
import type { CurrentSessionUser } from "@/lib/auth-user";
import type { LauncherDestinations } from "@/lib/app-launcher";
import { ATTENDANCE_READ, DEVICE_TAB } from "@/lib/attendance-module";
import { payrollBoardPath } from "@/lib/payroll-board";
import { payrollCyclePath } from "@/lib/payroll-cycle";
import { canManagePayroll, payrollTemplatePath } from "@/lib/payroll-template";
import { payrollReportsPath } from "@/lib/payroll-reports";
import { payrollTaxPath } from "@/lib/payroll-tax";
import { payrollProductsPath } from "@/lib/payroll-settings";
import { describeRequestAccess } from "@/lib/request-api";

export type SidebarGroup = "attendance" | "requests" | "personnel" | "payroll";
export type SidebarIcon = "dashboard" | "requests" | "warning" | "attendance" | "calendar" | "device"
  | "leave" | "reports" | "people" | "contracts" | "decisions" | "payroll" | "templates" | "tax" | "products" | "chart" | "mail" | "sms" | "link";

export type SidebarItem = { key: string; label: string; icon: SidebarIcon; href?: Route; children?: readonly { label: string; href: Route }[] };

export type ModuleSidebarConfig = {
  name: string;
  scope: string;
  items: SidebarItem[];
  legacyKeys?: readonly string[];
};

export function getModuleSidebar(group: SidebarGroup, account: CurrentSessionUser["account"], launcher: LauncherDestinations): ModuleSidebarConfig {
  const keys = account?.effectivePermissionKeys ?? [];
  const has = (permissions: readonly string[]) => account?.adminRole === "system_admin" || permissions.some((key) => keys.includes(key));
  const requests = describeRequestAccess(account);
  const dashboard = { key: "dashboard", label: "Dashboard", icon: "dashboard" } as const;
  const reports = { key: "reports", label: "Báo cáo", icon: "reports" } as const;
  const alerts = { key: "alerts", label: "Cảnh báo", icon: "warning" } as const;

  switch (group) {
    case "attendance": {
      const daysOff = [
        ...(has(ATTENDANCE_READ) ? [{ label: "Quản lý ngày nghỉ", href: "/user/attendance/holidays" as Route }] : []),
        ...(requests.canViewBalances ? [
          { label: "Bảng tổng hợp phép", href: "/user/attendance/leave-balances" as Route },
          { label: "Bảng tổng hợp nghỉ bù", href: "/user/attendance/compensatory" as Route },
        ] : []),
      ];
      return { name: "Chấm công", scope: "attendance.sidebar", items: [
        dashboard,
        ...(has(ATTENDANCE_READ) ? [
          { key: "timesheet", label: "Chấm công", icon: "attendance", href: "/user/attendance/timesheet", children: [
            { label: "Chấm công", href: "/user/attendance/timesheet" },
            { label: "Bảng chấm công", href: "/user/attendance/timesheet/boards" },
            { label: "Bảng chấm công ăn", href: "/user/attendance/timesheet/meals" },
            { label: "Tự động chấm công", href: "/user/attendance/timesheet/automatic" }
          ] },
          { key: "schedule", label: "Phân ca", icon: "calendar", href: "/user/attendance/shift-schedule", children: [
            { label: "Bảng phân ca", href: "/user/attendance/shift-schedule" },
            ...(has(["permission.attendance-timesheets.manage"]) ? [{ label: "Phân ca làm việc", href: "/user/attendance/shift-schedule/plans" }] as const : []),
            { label: "Bảng đăng ký ca", href: "/user/attendance/shift-schedule/registrations" }
          ] }
        ] as const : []),
        ...(has(DEVICE_TAB) ? [{ key: "devices", label: "Máy chấm", icon: "device", href: "/user/attendance/devices" }] as const : []),
        ...(daysOff.length ? [{ key: "leave", label: "Ngày nghỉ", icon: "leave", children: daysOff,
          href: requests.canViewBalances ? "/user/attendance/leave-balances" : daysOff[0].href }] as const : []),
        // AT-39: attendance reports.
        has(ATTENDANCE_READ) ? { ...reports, href: "/user/attendance/reports" } : reports
      ] };
    }
    case "requests":
      return { name: "Đơn từ", scope: "requests.sidebar", items: [
        dashboard,
        { key: "requests", label: "Đơn từ", icon: "requests", href: launcher.requests },
        ...(requests.canManageWorkflows ? [{ ...alerts, href: "/user/requests/alerts" }] as const : [])
      ] };
    case "personnel":
      return { name: "Nhân sự", scope: "hcns.sidebar", legacyKeys: ["dashboard", "people", "contracts", "decisions"], items: [
        ...(launcher.personnel ? [{ ...dashboard, href: "/apps/personnel/board?tab=ds-stream" }] as const : []),
        { key: "people", label: "Nhân sự", icon: "people", href: "/apps/personnel-profile-profile" },
        ...(has(["permission.hrm-contracts.view", "permission.hrm-contracts.manage", "employees.department.manage", "system.accounts.manage"])
          ? [{ key: "contracts", label: "Hợp đồng", icon: "contracts", href: "/apps/personnel-contract-contract" }] as const : []),
        { key: "decisions", label: "Quyết định", icon: "decisions", href: "/apps/personnel-decision" },
        ...(launcher.personnel ? [{ ...reports, href: "/apps/personnel/board" }] as const : []),
        alerts
      ] };
    case "payroll":
      return { name: "Bảng lương", scope: "payroll.sidebar", items: [
        { ...dashboard, href: payrollBoardPath },
        { key: "cycles", label: "Lương", icon: "payroll", href: payrollCyclePath },
        ...(canManagePayroll(account) ? [{ key: "templates", label: "Bảng lương", icon: "templates", href: payrollTemplatePath }] as const : []),
        { key: "tax", label: "Thuế TNCN", icon: "tax", ...(canManagePayroll(account) && { href: payrollTaxPath }) },
        { key: "products", label: "Sản phẩm", icon: "products", ...(canManagePayroll(account) && { href: payrollProductsPath }) },
        // Everyone: a report opens for the people listed as its viewers.
        { ...reports, icon: "chart", href: payrollReportsPath }
      ] };
  }
}

export type ModuleSidebarPreference = { order: string[]; hidden: string[] };

export function readModuleSidebarPreference(value: unknown, legacyKeys: readonly string[] = []): ModuleSidebarPreference {
  const asKeys = (input: unknown) => Array.isArray(input) ? [...new Set(input.filter((key): key is string => typeof key === "string"))] : [];
  if (value && typeof value === "object") {
    if ("menuKeys" in value && Array.isArray(value.menuKeys)) {
      const order = asKeys(value.menuKeys);
      return { order, hidden: legacyKeys.filter((key) => !order.includes(key)) };
    }
    if ("order" in value && "hidden" in value) return { order: asKeys(value.order), hidden: asKeys(value.hidden) };
  }
  return { order: [], hidden: [] };
}
