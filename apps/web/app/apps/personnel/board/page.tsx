import type { Route } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { PersonnelOverview } from "@/components/hcns/personnel-overview";
import { PersonnelReport } from "@/components/hcns/personnel-report";
import { PersonnelReportDesigner } from "@/components/hcns/personnel-report-designer";
import { PersonnelReportControls } from "@/components/hcns/personnel-report-controls";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { canViewPersonnelBoard } from "@/lib/personnel-access";
import { getPersonnelBoardData } from "@/lib/personnel-board-data";
import { personnelBoardPath, reportPeriods, reportTabs, type PersonnelBoardTab } from "@/lib/personnel-board-config";

const tabs = [...reportTabs, { key: "ds-stream", label: "Tổng quan" }] as const;
type BoardParams = { tab?: string; section?: string; period?: string; department?: string | string[]; mode?: string };

function tabHref(tab: PersonnelBoardTab, period?: string, departments: string[] = [], design = false) {
  const query = new URLSearchParams();
  if (tab !== "report") query.set("tab", tab);
  if (tab !== "ds-stream") {
    if (period && period !== "current") query.set("period", period);
    departments.forEach((id) => query.append("department", id));
    if (design) query.set("mode", "design");
  }
  return `${personnelBoardPath}${query.size ? `?${query}` : ""}` as Route;
}

export default async function PersonnelBoardPage({ searchParams }: { searchParams?: Promise<BoardParams> }) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account || account.accountStatus !== "active") redirect("/login?redirectTo=/apps/personnel/board");
  const { effectivePermissionKeys: keys } = account;
  const isAdmin = account.adminRole === "system_admin";
  if (!canViewPersonnelBoard(isAdmin, keys)) notFound();

  const params = await searchParams;
  const active = tabs.find(({ key }) => key === params?.tab) ?? tabs[0];
  const period = reportPeriods.find(({ key }) => key === params?.period) ?? reportPeriods[0];
  const departmentIds = [params?.department ?? []].flat().slice(0, 100);
  const overview = active.key === "ds-stream";
  const design = !overview && params?.mode === "design";
  const canReadPeople = isAdmin || keys.some((key) => ["employees.department.manage", "system.accounts.manage"].includes(key));
  const canReadContracts = isAdmin || keys.some((key) => ["permission.hrm-contracts.view", "permission.hrm-contracts.manage", "employees.department.manage", "system.accounts.manage"].includes(key));
  const data = overview ? null : await getPersonnelBoardData({
    tab: active.key, period: period.key, selectedDepartments: departmentIds, canReadPeople, canReadContracts
  });

  return (
    <UserFrame activeModule="hcns" sidebarItem={overview ? undefined : "reports"} title={design ? "Thiết kế báo cáo" : active.label}>
      <nav aria-label="Dashboard Nhân sự" className="attendance-board-tabs request-module-tabs personnel-dashboard-tabs">
        {tabs.map((tab) => (
          <Link key={tab.key} href={tabHref(tab.key, period.key, data?.selectedDepartments, design)}
            aria-current={active.key === tab.key ? "page" : undefined} className={active.key === tab.key ? "is-active" : undefined}>
            {tab.label}
          </Link>
        ))}
        {data && !design && active.key !== "ds-stream" && (
          <PersonnelReportControls tab={active.key} period={period} departments={data.departments}
            selectedDepartments={data.selectedDepartments} designHref={tabHref(active.key, period.key, data.selectedDepartments, true)} />
        )}
      </nav>
      {data && design ? (
        <PersonnelReportDesigner key={active.key} tab={active.key} data={data}
          href={tabHref(active.key, period.key, data.selectedDepartments)} />
      ) : data ? <PersonnelReport data={data} summary={active.key === "summary"} /> :
        <PersonnelOverview section={params?.section} canManage={isAdmin || keys.includes("employees.department.manage")} isAdmin={isAdmin} />}
    </UserFrame>
  );
}
