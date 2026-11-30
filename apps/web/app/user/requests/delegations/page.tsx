import { DelegationsBoard } from "@/components/user/delegations-board";
import { RequestModuleTabs } from "@/components/user/request-module-tabs";
import { UserFrame } from "@/components/user/user-frame";
import { getCurrentSessionUserOrSignOut } from "@/lib/auth-user";
import { getDelegations, getRequestAccess } from "@/lib/request-api";

type DelegationsPageProps = { searchParams?: Promise<{ scope?: string }> };

// AU-21: Đơn từ → Uỷ quyền.
export default async function DelegationsPage({ searchParams }: DelegationsPageProps) {
  const params = searchParams ? await searchParams : undefined;
  const access = await getRequestAccess();
  const me = (await getCurrentSessionUserOrSignOut())?.account?.employeeId ?? null;
  // An approval admin without a profile (the admin account) has only everyone's list.
  const scope = (params?.scope === "all" || !me) && access.canManageWorkflows ? "all" : "mine";
  const result = me || scope === "all" ? await getDelegations(scope) : null;

  return (
    <UserFrame activeModule="requests" showSearch title="Uỷ quyền duyệt">
      <DelegationsBoard
        canManage={result?.ok ? result.data.canManage : access.canManageWorkflows}
        items={result?.ok ? result.data.items : []}
        loadError={!result ? (access.canManageWorkflows ? undefined : "Tài khoản chưa gắn hồ sơ nhân sự.") : result.ok ? undefined : result.error}
        me={me}
        moduleTabs={<RequestModuleTabs active="delegations" />}
        scope={scope}
      />
    </UserFrame>
  );
}
