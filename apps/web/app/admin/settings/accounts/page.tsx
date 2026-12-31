import { AdminUserListBoard } from "@/components/admin/admin-user-list-board";
import { UserListSearch } from "@/components/admin/user-list-search";
import { UserFrame } from "@/components/user/user-frame";
import { getAccountAccessData } from "@/lib/account-access-api";

const distinct = (values: string[]) => [...new Set(values.filter(Boolean))];

export default async function AdminSettingsAccountsPage() {
  const accountAccessData = await getAccountAccessData();

  const { accounts, availableEmployees, groups } = accountAccessData;
  const search = <UserListSearch
    accounts={{ departments: distinct(accounts.map(({ department }) => department)), titles: [], groups: distinct(groups.map(({ name }) => name)) }}
    employees={{ departments: distinct(availableEmployees.map(({ department }) => department)), titles: distinct(availableEmployees.map(({ title }) => title)), groups: [] }} />;

  return (
    <UserFrame activeModule="admin" search={search} title="Danh sách người dùng">
      <AdminUserListBoard data={accountAccessData} />
    </UserFrame>
  );
}
