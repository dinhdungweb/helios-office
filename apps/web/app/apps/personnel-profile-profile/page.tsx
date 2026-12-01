import Link from "next/link";
import { HcnsDashboardBoard } from "@/components/hcns/hcns-dashboard-board";
import { PersonnelDirectoryBoard } from "@/components/user/personnel-directory-board";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getEmployeeDirectoryData } from "@/lib/employee-directory-api";
import { getHcnsDashboardData } from "@/lib/hcns-dashboard-api";

export default async function PersonnelProfileDirectoryPage({ searchParams }: { searchParams?: Promise<{ filter?: string; view?: string }> }) {
  const { filter, view } = (await searchParams) ?? {};
  const user = await getCurrentSessionUserOrSignOut();
  const permissions = user?.account?.effectivePermissionKeys ?? [];
  const canOpenDashboard = permissions.some((key) => key.startsWith("hr.dashboard.") && key.endsWith(".view"));
  const dashboardView = canOpenDashboard && (view === "summary" || view === "overview") ? view : undefined;
  const baseHref = "/apps/personnel-profile-profile";
  const moduleNav = canOpenDashboard ? (
    <nav className="attendance-board-tabs personnel-module-tabs" aria-label="Phân hệ Nhân sự">
      <Link href={`${baseHref}?view=summary`} className={dashboardView ? "is-active" : undefined} aria-current={dashboardView ? "page" : undefined}>Dashboard</Link>
      <Link href={baseHref} className={dashboardView ? undefined : "is-active"} aria-current={dashboardView ? undefined : "page"}>Hồ sơ</Link>
    </nav>
  ) : null;

  if (dashboardView) {
    const data = await getHcnsDashboardData(permissions);
    const isSystemAdmin = user?.account?.adminRole === "system_admin";
    return (
      <UserFrame activeModule="hcns-employees" title="Dashboard Nhân sự">
        {moduleNav}
        <HcnsDashboardBoard
          data={data}
          baseHref={baseHref}
          view={dashboardView}
          isSystemAdmin={isSystemAdmin}
          canManagePersonnel={isSystemAdmin || permissions.includes("employees.department.manage")}
        />
      </UserFrame>
    );
  }

  const initialFilter = filter === "active" || filter === "new" || filter === "resigned" ? filter : "all";
  const data = await getEmployeeDirectoryData();

  return (
    <UserFrame activeModule="hcns-employees" showSearch title="Danh sách nhân sự">
      {moduleNav}
      <PersonnelDirectoryBoard key={initialFilter} data={data} initialFilter={initialFilter} />
    </UserFrame>
  );
}
