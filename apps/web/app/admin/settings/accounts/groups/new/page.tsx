import { UserGroupCreateBoard } from "@/components/admin/user-group-create-board";
import { UserGroupSearch } from "@/components/admin/user-group-search";
import { UserFrame } from "@/components/user/user-frame";
import { getAccountAccessData } from "@/lib/account-access-api";

// "Nhân bản" opens this page with ?copy= and the values of that group.
export default async function NewUserGroupPage({ searchParams }: { searchParams: Promise<{ copy?: string }> }) {
  const [accountAccessData, { copy }] = await Promise.all([getAccountAccessData(), searchParams]);
  const source = accountAccessData.groups.find(({ id }) => id === copy);

  return (
    <UserFrame activeModule="admin" search={<UserGroupSearch />} title="Tạo mới nhóm">
      <UserGroupCreateBoard key={source?.id ?? "new"} copy data={accountAccessData} group={source} />
    </UserFrame>
  );
}
