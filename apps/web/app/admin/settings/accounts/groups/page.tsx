import { UserGroupListBoard } from "@/components/admin/user-group-list-board";
import { UserGroupSearch } from "@/components/admin/user-group-search";
import { UserFrame } from "@/components/user/user-frame";
import { getAccountAccessData } from "@/lib/account-access-api";

export default async function UserGroupSettingsPage() {
  const accountAccessData = await getAccountAccessData();

  return (
    <UserFrame activeModule="admin" search={<UserGroupSearch fromList />} title="Danh sách nhóm">
      <UserGroupListBoard data={accountAccessData} />
    </UserFrame>
  );
}
