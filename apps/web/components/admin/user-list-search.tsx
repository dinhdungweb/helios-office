"use client";

import { useSearchParams } from "next/navigation";
import { DaysOffSearch } from "@/components/attendance/days-off-search";

export type UserListSearchOptions = { departments: string[]; titles: string[]; groups: string[] };

// The box in the top bar searches the open tab, with that tab's own conditions.
export function UserListSearch({ accounts, employees }: { accounts: UserListSearchOptions; employees: UserListSearchOptions }) {
  const params = useSearchParams();
  const waiting = params.get("tab") === "unprovisioned";
  const options = waiting ? employees : accounts;
  return <DaysOffSearch key={params.get("tab") ?? ""} q={params.get("q") ?? ""} storage={waiting ? "users-unprovisioned" : "users"} fields={[
    { key: "department", title: "Phòng ban", options: options.departments },
    waiting ? { key: "title", title: "Chức vụ", options: options.titles } : { key: "group", title: "Nhóm", options: options.groups }
  ]} />;
}
