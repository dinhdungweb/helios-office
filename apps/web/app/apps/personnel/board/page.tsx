import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PersonnelOverview } from "@/components/hcns/personnel-overview";
import { PersonnelReport } from "@/components/hcns/personnel-report";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { canViewPersonnelBoard } from "@/lib/personnel-access";
import { getHcnsDashboardData } from "@/lib/hcns-dashboard-api";

const board = "/apps/personnel/board";
const tabs = [
  { key: "report", label: "Báo cáo", href: board },
  { key: "summary", label: "Tổng hợp", href: `${board}?tab=summary` },
  { key: "ds-stream", label: "Tổng quan", href: `${board}?tab=ds-stream` }
] as const;

export default async function PersonnelBoardPage({ searchParams }: {
  searchParams?: Promise<{ tab?: string; section?: string }>;
}) {
  const user = await getCurrentSessionUserOrSignOut();
  const account = user?.account;
  if (!account || account.accountStatus !== "active") redirect("/login?redirectTo=/apps/personnel/board");

  const { effectivePermissionKeys: keys, adminRole } = account;
  if (!canViewPersonnelBoard(adminRole === "system_admin", keys)) {
    notFound();
  }

  const params = await searchParams;
  const active = tabs.find(({ key }) => key === params?.tab) ?? tabs[0];
  const data = active.key === "ds-stream" ? null : await getHcnsDashboardData(adminRole === "system_admin" ? undefined : keys);

  return (
    <UserFrame activeModule="hcns" title={active.label}>
      <nav aria-label="Dashboard Nhân sự" className="attendance-board-tabs request-module-tabs">
        {tabs.map((tab) => (
          <Link key={tab.key} href={tab.href} aria-current={active.key === tab.key ? "page" : undefined}
            className={active.key === tab.key ? "is-active" : undefined}>{tab.label}</Link>
        ))}
      </nav>
      {data ? <PersonnelReport data={data} detailed={active.key === "summary"} /> :
        <PersonnelOverview section={params?.section} />}
    </UserFrame>
  );
}
