import type { Route } from "next";
import Link from "next/link";
import { List } from "@/lib/icons";
import { getRequestAccess } from "@/lib/request-api";

export type RequestModuleTabKey = "dashboard" | "list" | "balances" | "calendar" | "delegations" | "settings";

// Tab bar of the "Đơn từ" module, like 1Office: everyone has their requests and leave balance; leave
// delegation of approvals (AU-21) for anyone with a profile; settings show to people who manage leave (settings live in their module).
export async function RequestModuleTabs({ active, compact = false }: { active: RequestModuleTabKey; compact?: boolean }) {
  const access = await getRequestAccess();
  const tabs: Array<{ key: RequestModuleTabKey; label: string; href: string; show: boolean }> = [
    { key: "dashboard", label: "Dashboard", href: "/user/requests/dashboard", show: true },
    { key: "list", label: "Danh sách đơn", href: "/user/requests", show: true },
    { key: "balances", label: "Quỹ phép", href: "/user/requests/balances", show: true },
    { key: "calendar", label: "Lịch nghỉ", href: "/user/requests/calendar", show: access.hasProfile || access.canViewAll },
    { key: "delegations", label: "Uỷ quyền", href: "/user/requests/delegations", show: access.hasProfile || access.canManageWorkflows },
    { key: "settings", label: "Cài đặt", href: "/user/requests/settings/leave-types", show: access.canManageLeave }
  ];

  const links = tabs.filter((tab) => tab.show).map((tab) => (
    <Link key={tab.key} aria-current={tab.key === active ? "page" : undefined} className={tab.key === active ? "is-active" : undefined} href={tab.href as Route}>
      {tab.label}
    </Link>
  ));

  return compact ? (
    <details className="request-module-menu">
      <summary aria-label="Mở phân hệ Đơn từ"><List size={17} aria-hidden="true" /></summary>
      <nav aria-label="Phân hệ Đơn từ">{links}</nav>
    </details>
  ) : <nav className="attendance-board-tabs request-module-tabs" aria-label="Phân hệ Đơn từ">{links}</nav>;
}
