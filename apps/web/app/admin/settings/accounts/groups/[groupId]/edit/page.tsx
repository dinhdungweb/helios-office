import { notFound } from "next/navigation";
import { UserGroupCreateBoard } from "@/components/admin/user-group-create-board";
import { UserGroupSearch } from "@/components/admin/user-group-search";
import { UserFrame } from "@/components/user/user-frame";
import { getAccountAccessData } from "@/lib/account-access-api";

export default async function EditUserGroupPage({ params }: { params: Promise<{ groupId: string }> }) {
  const groupId = decodeURIComponent((await params).groupId);
  const accountAccessData = await getAccountAccessData();
  const group = accountAccessData.groups.find(({ id }) => id === groupId);
  if (!group) notFound();

  return (
    <UserFrame activeModule="admin" search={<UserGroupSearch />} title="Sửa nhóm">
      <UserGroupCreateBoard data={accountAccessData} group={group} />
    </UserFrame>
  );
}
