import { notFound } from "next/navigation";
import { UserGroupDetailBoard } from "@/components/admin/user-group-detail-board";
import { UserGroupSearch } from "@/components/admin/user-group-search";
import { UserFrame } from "@/components/user/user-frame";
import { getAccountAccessData } from "@/lib/account-access-api";
import { loadPermissionGroupHistory } from "@/lib/permission-group-history";

export default async function UserGroupDetailPage({ params }: { params: Promise<{ groupId: string }> }) {
  const groupId = decodeURIComponent((await params).groupId);
  const { accounts, groups, permissions } = await getAccountAccessData();
  const group = groups.find(({ id }) => id === groupId);
  if (!group) notFound();
  const history = await loadPermissionGroupHistory(group.id);

  return (
    <UserFrame activeModule="admin" search={<UserGroupSearch />} title={group.name}>
      <UserGroupDetailBoard key={group.id} accounts={accounts.filter((account) => account.groupId === group.id)} group={group}
        history={history.ok ? history.data : null} permissions={permissions} />
    </UserFrame>
  );
}
