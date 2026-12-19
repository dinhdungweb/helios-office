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
  labelIds?: string;
  labelMode?: "any" | "all";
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
    labelIds: /^[a-f0-9-]{36}(?:,[a-f0-9-]{36}){0,99}$/i.test(text("labelIds",4000))?text("labelIds",4000):"",
    labelMode: params?.labelMode==="all"?"all":"any",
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
  if(query.labelIds){params.set("labelIds",query.labelIds);if(query.labelMode==="all")params.set("labelMode","all");}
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

export function personnelEditHref(employeeId: string, query: PersonnelListQuery) {
  const params = new URLSearchParams({ ID: employeeId, app_ctx: "list" });
  for (const [key, value] of personnelListParams(query)) params.set(key, value);
  return `/apps/personnel-profile-profile/edit?${params}` as const;
}

export function personnelDetailHref(employeeId: string) {
  return `/user?customMenu=employee-profile&employeeId=${encodeURIComponent(employeeId)}` as const;
}

// Empty URLs must not create an empty selection token before the first real label.
export function personnelLabelIds(value?:string){return [...new Set((value??"").split(",").map(id=>id.trim()).filter(Boolean))];}
