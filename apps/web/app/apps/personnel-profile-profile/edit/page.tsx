import { notFound, redirect } from "next/navigation";
import {getReceiptsAction} from "@/lib/personnel-category-actions";
import { PersonnelProfileEditBoard } from "@/components/user/personnel-profile-edit-board";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getEmployeeForEdit, getLinkableEmployeeAccounts } from "@/lib/employee-directory-api";
import { getEmployeeEditOptions } from "@/lib/employee-profile-api";
import { getEmployeeRecords } from "@/lib/employee-records-api";
import { getEmployeeWelfare } from "@/lib/employee-welfare-api";
import { personnelDetailHref, personnelEditHref, personnelListHref, readPersonnelListQuery } from "@/lib/personnel-list-query";
import { getSalaryComponents, getSalaryHistory } from "@/lib/salary-profiles-api";
import { getWorkplaceData } from "@/lib/workplace-api";

export default async function PersonnelProfileEditPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const id = params.ID;
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) notFound();
  const query = readPersonnelListQuery(params);
  const returnHref = personnelListHref(query);
  const account = (await getCurrentSessionUserOrSignOut())?.account;
  if (!account || account.accountStatus !== "active") {
    redirect(`/login?redirectTo=${encodeURIComponent(personnelEditHref(id, query))}`);
  }
  const admin = account.adminRole === "system_admin";
  if (!admin && !account.effectivePermissionKeys.includes("employees.department.manage")) notFound();

  // Resolve the HR scope before loading any related records, especially for account managers.
  const employee = await getEmployeeForEdit(id).catch(() => null);
  const mayLinkAccount = admin || account.effectivePermissionKeys.includes("system.accounts.manage");
  const data = employee && await Promise.all([
    getEmployeeEditOptions(employee).catch(() => null),
    getEmployeeRecords(id),
    getEmployeeWelfare(id),
    getSalaryHistory(id),
    mayLinkAccount ? getLinkableEmployeeAccounts(id).catch(() => null) : null,
    getWorkplaceData()
  ]);
  if (!employee || !data || !data[0]) {
    return (
      <UserFrame activeModule="hcns-employees" title="Sửa hồ sơ nhân sự">
        <main className="account-api-banner admin-user-api-banner">
          <p role="alert">Không thể tải hồ sơ để chỉnh sửa. Vui lòng kiểm tra quyền truy cập hoặc thử lại.</p>
          <a href={returnHref}>Quay lại danh sách nhân sự</a>
        </main>
      </UserFrame>
    );
  }
  const [options, records, welfare, salary, accounts, workplaceData] = data;
  const workplaces = workplaceData.workplaces.filter(row => row.status === "active").map(({ id, name }) => ({ id, name }));
  const components = salary.ok && salary.data.permissions.canManage ? await getSalaryComponents() : null;
  return (
    <UserFrame activeModule="hcns-employees" title="Sửa hồ sơ nhân sự">
      <PersonnelProfileEditBoard receipts={await getReceiptsAction()}
        key={employee.id}
        employee={employee}
        options={{ ...options, accounts: accounts ?? [], workplaces }}
        records={records.ok ? records.data : null}
        welfare={welfare}
        salary={salary}
        salaryComponents={components?.ok ? components.data : []}
        canLinkAccount={mayLinkAccount && accounts !== null}
        returnHref={returnHref}
        detailHref={personnelDetailHref(employee.id)}
      />
    </UserFrame>
  );
}
