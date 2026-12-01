import { HcnsDashboardBoard } from "@/components/hcns/hcns-dashboard-board";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUser } from "@/lib/auth-user";
import { getHcnsDashboardData } from "@/lib/hcns-dashboard-api";

export default async function HcnsDashboardPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view } = await searchParams;
  const user = await getCurrentSessionUser();
  const permissions = user?.account?.effectivePermissionKeys ?? [];
  const data = await getHcnsDashboardData(permissions);
  const isSystemAdmin = user?.account?.adminRole === "system_admin";

  return (
    <UserFrame activeModule="hcns-employees" title="Dashboard Nhân sự">
      <HcnsDashboardBoard
        data={data}
        baseHref="/hcns"
        view={view === "overview" ? "overview" : "summary"}
        isSystemAdmin={isSystemAdmin}
        canManagePersonnel={isSystemAdmin || permissions.includes("employees.department.manage")}
      />
    </UserFrame>
  );
}
