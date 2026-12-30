import type { AttendanceReportPerson } from "@/lib/attendance-report-types";

export const payrollReportsPath = "/apps/payroll/reports";

export const payrollReportKeys = ["received", "basic", "real", "insurance", "month", "year", "ratio"] as const;
export type PayrollReportKey = typeof payrollReportKeys[number];
export const isPayrollReportKey = (key: string): key is PayrollReportKey => (payrollReportKeys as readonly string[]).includes(key);

export type PayrollReportItem = { key: string; group: string; title: string; viewers: AttendanceReportPerson[] };
export type PayrollReportCatalog = { canManage: boolean; items: PayrollReportItem[]; people: AttendanceReportPerson[] };
export type PayrollReportColumn = { key: string; label: string; group?: string; text?: boolean; center?: boolean; hint?: string };
export type PayrollReport = {
  key: PayrollReportKey; year: string; month: number; heading: string; canManage: boolean;
  departments: { id: string; name: string; parentId: string | null }[]; keywords: string[];
  columns: PayrollReportColumn[]; rows: { id: string; level?: number; cells: Record<string, string> }[];
};

export type PayrollReportFilter = { year: string; month: string; level: string; departments: string[]; status: string; keyword: string; q: string };
type FilterField = keyof PayrollReportFilter;

// The filters 1Office shows on each report.
const fields: Record<PayrollReportKey, FilterField[]> = {
  received: ["year", "departments", "status", "keyword", "q"], basic: ["year", "departments", "q"], insurance: ["year", "departments", "q"],
  real: ["month", "level", "departments"], month: ["month", "level", "departments"], year: ["year", "level", "departments"], ratio: ["year", "departments"]
};
export const payrollReportFields = (key: PayrollReportKey) => fields[key];

const queryKeys = ["year", "month", "level", "departments", "status", "keyword", "q"] as const;

// Keeps only the filters the reports know, so nothing else in the address reaches the API.
export function payrollReportQuery(params: Record<string, string | string[] | undefined>) {
  const query = new URLSearchParams();
  for (const key of queryKeys) {
    const value = params[key];
    if (typeof value === "string" && value) query.set(key, value.slice(0, key === "departments" ? 4000 : 120));
  }
  return query.toString();
}

export function payrollReportFilterQuery(key: PayrollReportKey, filter: PayrollReportFilter) {
  const shown = fields[key], [month, year] = filter.month.split("/");
  return payrollReportQuery({ ...Object.fromEntries(shown.filter((field) => field !== "month" && field !== "departments").map((field) => [field, (filter[field] as string).trim()])),
    ...(shown.includes("month") && { month: String(Number(month)), year }), departments: filter.departments.join(",") });
}

export function payrollReportFilterError(key: PayrollReportKey, filter: PayrollReportFilter) {
  if (fields[key].includes("month")) return /^(0[1-9]|1[0-2])\/20\d{2}$/.test(filter.month) ? "" : "Tháng không hợp lệ";
  return /^20\d{2}$/.test(filter.year) ? "" : "Năm không hợp lệ";
}

// Reports under the group they belong to, in the order they arrive.
export function payrollReportGroups<T extends { group: string }>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(item.group, [...groups.get(item.group) ?? [], item]);
  return [...groups].map(([label, rows]) => ({ label, rows }));
}
