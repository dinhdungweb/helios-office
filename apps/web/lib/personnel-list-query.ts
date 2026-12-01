import type { PersonnelFilter } from "./dashboard-filters";

export const personnelListFilters = [
  { key: "departmentId", label: "Phòng ban", options: "departments" },
  { key: "positionId", label: "Vị trí", options: "positions" },
  { key: "jobTitleId", label: "Chức vụ", options: "jobTitles" }
] as const;

export type PersonnelListQuery = {
  filter: PersonnelFilter;
  q: string;
  departmentId: string;
  positionId: string;
  jobTitleId: string;
  page: number;
};

export function readPersonnelListQuery(params?: Record<string, string | string[] | undefined>): PersonnelListQuery {
  const text = (key: string, limit: number) => {
    const value = params?.[key];
    return typeof value === "string" && value.trim().length <= limit ? value.trim() : "";
  };
  const filter = params?.filter;
  const page = Number(text("page", 7));
  return {
    filter: filter === "active" || filter === "new" || filter === "resigned" ? filter : "all",
    q: text("q", 200),
    departmentId: text("departmentId", 128),
    positionId: text("positionId", 128),
    jobTitleId: text("jobTitleId", 128),
    page: Number.isInteger(page) && page > 0 && page <= 1_000_000 ? page : 1
  };
}

export function personnelListParams(query: PersonnelListQuery) {
  const params = new URLSearchParams();
  if (query.filter !== "all") params.set("filter", query.filter);
  if (query.q) params.set("q", query.q);
  for (const { key } of personnelListFilters) {
    if (query[key]) params.set(key, query[key]);
  }
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

export function personnelListHref(query: PersonnelListQuery) {
  const params = personnelListParams(query);
  return params.size ? `/apps/personnel-profile-profile?${params}` as const : "/apps/personnel-profile-profile";
}
