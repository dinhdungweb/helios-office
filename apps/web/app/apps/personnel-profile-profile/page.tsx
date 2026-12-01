import { redirect } from "next/navigation";
import { PersonnelDirectoryBoard } from "@/components/user/personnel-directory-board";
import { UserFrame } from "@/components/user/user-frame";
import { WorkDirectoryBoard } from "@/components/user/work-directory-board";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getEmployeeDirectoryData, getEmployeeImportType, getWorkDirectory } from "@/lib/employee-directory-api";

export default async function PersonnelProfileDirectoryPage({ searchParams }: {
  searchParams?: Promise<{ filter?: string; view?: string; q?: string; page?: string }>;
}) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account || account.accountStatus !== "active") redirect("/login?redirectTo=/apps/personnel-profile-profile");

  const params = await searchParams;
  const canViewProfiles = account.adminRole === "system_admin" ||
    account.effectivePermissionKeys.some((key) => key === "employees.department.manage" || key === "system.accounts.manage");

  if (!canViewProfiles || params?.view === "directory") {
    const q = typeof params?.q === "string" ? params.q.trim().slice(0, 100) : "";
    const requestedPage = Number(params?.page);
    const page = Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= 1_000_000 ? requestedPage : 1;
    const data = await getWorkDirectory(q, page);
    if (data && data.page > data.pageCount) {
      const query = new URLSearchParams({ view: "directory", q, page: String(data.pageCount) });
      redirect(`/apps/personnel-profile-profile?${query}`);
    }

    return (
      <UserFrame activeModule="directory" title="Danh bạ nhân viên">
        <WorkDirectoryBoard data={data} key={q} q={q} />
      </UserFrame>
    );
  }

  const filter = params?.filter;
  const initialFilter = filter === "active" || filter === "new" || filter === "resigned" ? filter : "all";
  const [data, importType] = await Promise.all([getEmployeeDirectoryData(), getEmployeeImportType()]);

  return (
    <UserFrame activeModule="hcns-employees" showSearch title="Danh sách nhân sự">
      <PersonnelDirectoryBoard key={initialFilter} data={data} importType={importType} initialFilter={initialFilter} />
    </UserFrame>
  );
}
