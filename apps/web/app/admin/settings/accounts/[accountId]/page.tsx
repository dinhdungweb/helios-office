import { notFound } from "next/navigation";
import { AdminUserDetailBoard } from "@/components/admin/admin-user-detail-board";
import { UserFrame } from "@/components/user/user-frame";
import { getAccountAccessData, getAccountActivity, getAccountEffectivePermissions } from "@/lib/account-access-api";
import { getDeviceAuthData } from "@/lib/device-auth-api";
import { getAccountLoginHistory } from "@/lib/login-activity-api";

type AdminUserDetailPageProps = {
  params: Promise<{
    accountId: string;
  }>;
};

function titleForAccount(account: { employeeCode?: string; username?: string | null; email: string | null }) {
  return account.employeeCode ?? (account.email?.includes("@") ? account.email.split("@")[0] : account.email ?? account.username ?? "");
}

export default async function AdminUserDetailPage({ params }: AdminUserDetailPageProps) {
  const { accountId } = await params;
  const decodedAccountId = decodeURIComponent(accountId);
  const [accountAccessData, deviceAuthData] = await Promise.all([getAccountAccessData(), getDeviceAuthData()]);
  const account = accountAccessData.accounts.find(
    (item) => item.id === decodedAccountId || item.employeeCode === decodedAccountId
  );

  if (!account || account.role === "system_admin") {
    notFound();
  }

  // The URL may carry the employee code; the history API wants the account id.
  const [loginHistory, effectiveGrants, activity] = await Promise.all([
    getAccountLoginHistory(account.id).catch(() => null),
    getAccountEffectivePermissions(account.id).catch(() => null),
    getAccountActivity(account.id).catch(() => null)
  ]);

  return (
    <UserFrame activeModule="admin" showSearch title={titleForAccount(account)}>
      <AdminUserDetailBoard
        account={account}
        activity={activity}
        data={accountAccessData}
        deviceRequests={deviceAuthData.source === "api" ? deviceAuthData.requests : null}
        effectiveGrants={effectiveGrants}
        loginHistory={loginHistory}
      />
    </UserFrame>
  );
}
