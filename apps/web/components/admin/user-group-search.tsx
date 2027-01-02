"use client";

import { useSearchParams } from "next/navigation";
import { DaysOffSearch } from "@/components/attendance/days-off-search";

// The box in the top bar. On the pages of one group it searches the list, as on 1Office.
export function UserGroupSearch({ fromList = false }: { fromList?: boolean }) {
  const q = useSearchParams().get("q") ?? "";
  return <DaysOffSearch q={q} storage="user-groups" target={fromList ? undefined : "/admin/settings/accounts/groups"} fields={[
    { key: "name", title: "Tên nhóm" },
    { key: "end", title: "Ngày tạo" },
    { key: "systemAdmin", title: "Quản trị hệ thống", options: ["Có", "Không"] }
  ]} />;
}
