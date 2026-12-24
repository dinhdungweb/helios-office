import { redirect } from "next/navigation";
import { employeeRankLabel } from "@/lib/employee-profile-display";
import { ProfileBoard, type ProfileTabKey } from "@/components/user/profile-board";
import { MyProfileUpdate } from "@/components/user/my-profile-update";
import { UserFrame } from "@/components/user/user-frame";
import { getMyContracts, getMyProfile } from "@/lib/my-profile-api";
import { getWorkHistory } from "@/lib/work-history-api";
import { getEmployeeRewards } from "@/lib/employee-rewards-api";
import { getEmployeeDisciplines } from "@/lib/employee-disciplines-api";
import { getEmployeeWelfare } from "@/lib/employee-welfare-api";

export async function MyProfile({ activeTab = "overview" }: { activeTab?: ProfileTabKey }) {
  if (activeTab === "furlough") redirect("/user/requests/balances");
  const [profile, contracts] = await Promise.all([
    getMyProfile(), activeTab === "work" ? getMyContracts() : null
  ]);
  const data = profile.data;
  if (!data) {
    return (
      <UserFrame activeModule="profile" title="Hồ sơ của tôi">
        <main className="employee-profile-page">
          <section className="account-api-banner" role="alert">{profile.error}</section>
        </main>
      </UserFrame>
    );
  }

  const [work, rewards, disciplines, welfare] = await Promise.all([
    activeTab === "work" ? getWorkHistory(data.employee.id) : null,
    activeTab === "overview" || activeTab === "allowance" ? getEmployeeRewards(data.employee.id) : undefined,
    activeTab === "overview" || activeTab === "allowance" ? getEmployeeDisciplines(data.employee.id) : undefined,
    activeTab === "benefit" ? getEmployeeWelfare(data.employee.id) : undefined
  ]);
  return (
    <UserFrame activeModule="profile" title={data.employee.fullName}>
      <ProfileBoard
        activeTab={activeTab}
        employee={data.employee}
        rankLabel={employeeRankLabel(data.employee, data.options.jobLevels ?? [], data.options.jobTitles)}
        selfService={<MyProfileUpdate profile={data.employee.profileData} records={data.records} options={data.options} />}
        records={{ ...data.records, permissions: { ...data.records.permissions, canManage: false, canManageSensitive: false } }}
        salary={{ history: { ...data.salary, permissions: { ...data.salary.permissions, canManage: false } }, components: [] }}
        workHistory={work ? work.ok ? { history: work.data } : { history: null, error: work.error } : undefined}
        rewards={rewards?.ok ? { ok: true, data: { ...rewards.data, permissions: { ...rewards.data.permissions, canAdd: false, canSetAmount: false } } } : rewards}
        disciplines={disciplines?.ok ? {
          ok: true,
          data: { ...disciplines.data, penalties: [], permissions: { ...disciplines.data.permissions, canAdd: false, canSetCompensation: false } }
        } : disciplines}
        welfare={welfare?.ok ? {
          ok: true,
          data: { ...welfare.data, benefits: [], packages: [], permissions: { ...welfare.data.permissions, canAssign: false, canSetAmount: false } }
        } : welfare}
        ownContracts={contracts?.data}
        ownContractsError={contracts?.error}
      />
    </UserFrame>
  );
}
