"use client";

import { useSearchParams } from "next/navigation";

const titles: Record<string, string> = { businessUnit: "Danh sách nghiệp vụ", departmentType: "Loại phòng ban" };

/** 1Office names the page after the open tab; a closed department is still in "Danh sách phòng ban". */
export function DepartmentPageTitle() {
  return <>{titles[useSearchParams().get("tab") ?? ""] ?? "Danh sách phòng ban"}</>;
}
