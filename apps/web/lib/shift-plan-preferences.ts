"use server";

import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";
import { PLAN_COLUMNS } from "./shift-plan-columns";

const endpoint = () => `${getApiBaseUrl()}/user-preferences/attendance.shift-plans.layout`;

function validLayout(query: URLSearchParams) {
  const layout = new URLSearchParams();
  const fields = PLAN_COLUMNS.map(({ key }) => key);
  for (const key of ["hide", "columns"]) {
    const values = [...new Set((query.get(key) ?? "").split(",").filter((value) => fields.includes(value) || (key === "hide" && value === "none")))];
    if (values.length) layout.set(key, values.join(","));
  }
  const sort = query.get("sort");
  if (sort && PLAN_COLUMNS.some((column) => column.sort === sort)) layout.set("sort", sort);
  const order = query.get("order");
  if (order === "asc" || order === "desc") layout.set("order", order);
  return layout;
}

export async function readShiftPlanPreference() {
  try {
    const token = await getSessionAccessToken();
    if (!token) return "";
    const response = await fetch(endpoint(), { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    const result = response.ok ? await response.json() as { value?: { query?: unknown } } : null;
    return typeof result?.value?.query === "string" ? validLayout(new URLSearchParams(result.value.query)).toString() : "";
  } catch {
    return "";
  }
}

export async function saveShiftPlanPreference(query: string) {
  const token = await getSessionAccessToken();
  if (!token) return false;
  const response = await fetch(endpoint(), {
    method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ value: { query: validLayout(new URLSearchParams(query)).toString() } })
  }).catch(() => null);
  return Boolean(response?.ok);
}
