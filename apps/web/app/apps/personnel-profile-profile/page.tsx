import { getAccountProvisionOptions } from "@/lib/account-access-api";
import { redirect } from "next/navigation";
import { PersonnelDirectoryBoard } from "@/components/user/personnel-directory-board";
import { UserFrame } from "@/components/user/user-frame";
import { WorkDirectoryBoard } from "@/components/user/work-directory-board";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getEmployeeImportType, getPersonnelListData, getWorkDirectory } from "@/lib/employee-directory-api";
import { MagnifyingGlass } from "@/lib/icons";
import { personnelListHref, personnelListParams, readPersonnelListQuery, type PersonnelListQuery } from "@/lib/personnel-list-query";

function PersonnelSearch({ query }: { query: PersonnelListQuery }) {
  const params = personnelListParams({ ...query, q: "", page: 1 });
  return (
    <form action="/apps/personnel-profile-profile" className="user-top-search" role="search" aria-label="Tìm kiếm hồ sơ nhân sự">
      {Array.from(params, ([name, value]) => <input key={name} name={name} type="hidden" value={value} />)}
      <button className="icon-button" type="submit" aria-label="Tìm kiếm hồ sơ nhân sự">
        <MagnifyingGlass size={17} weight="duotone" aria-hidden="true" />
      </button>
      <input aria-label="Tìm hồ sơ nhân sự" defaultValue={query.q} maxLength={200} name="q" type="search" placeholder="Tìm kiếm" />
    </form>
  );
}

export default async function PersonnelProfileDirectoryPage({ searchParams }: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account || account.accountStatus !== "active") redirect("/login?redirectTo=/apps/personnel-profile-profile");

  const params = await searchParams;
  const canEditProfiles = account.adminRole === "system_admin" || account.effectivePermissionKeys.includes("employees.department.manage");
  const canViewProfiles = canEditProfiles || account.effectivePermissionKeys.includes("system.accounts.manage");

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

  const query = readPersonnelListQuery(params);
  const canProvision = account.adminRole === "system_admin" || account.effectivePermissionKeys.includes("system.accounts.manage");
  const [data, importType, provisionOptions] = await Promise.all([
    getPersonnelListData(query), getEmployeeImportType(),
    canProvision ? getAccountProvisionOptions().catch(() => null) : null
  ]);
  if (data.source === "api" && data.pagination.page > data.pagination.pageCount) {
    redirect(personnelListHref({ ...query, page: data.pagination.pageCount }));
  }
  const queryKey = personnelListParams({ ...query, page: 1 }).toString();

  return (
    <UserFrame activeModule="hcns-employees" search={<PersonnelSearch key={queryKey} query={query} />} title="Danh sách nhân sự">
      <PersonnelDirectoryBoard provisionOptions={provisionOptions} canEdit={canEditProfiles} key={queryKey} data={data} importType={importType} query={query} />
    </UserFrame>
  );
}
