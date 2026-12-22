// Employee IDs include imported string keys as well as generated UUIDs.
// Only one unambiguous path segment may reach the detail endpoint.
export function isLeaveEmployeeId(value: string) {
  return /^[A-Za-z0-9_-]{1,160}$/.test(value);
}

export type LeaveGroup = {
  total: number;
  used: number;
  expired: number;
  closing: number;
};
export type LeaveReportRow = {
  employee: {
    id: string;
    code: string;
    fullName: string;
    department: { id: string; name: string };
  };
  total: LeaveGroup;
  carryover: LeaveGroup;
  annual: LeaveGroup;
  seniority: LeaveGroup;
  advance: number;
  remaining: number;
};
export type LeaveReport = {
  canConfigurePolicy?: boolean;
  adjustableIds?: string[];
  year: number;
  month: number | null;
  items: LeaveReportRow[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
};
export type LeaveReportOptions = {
  employeeId?: { value: string; label: string }[];
  departmentId: { value: string; label: string }[];
  positionId: { value: string; label: string }[];
  jobTitleId: { value: string; label: string }[];
};
export type LeaveManualRow = {
  id?: string;
  date: string;
  category: string;
  amount: number;
  note: string;
};
export type LeaveManualData = { revision: string; rows: LeaveManualRow[] };
export type LeaveImportHistory = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: string;
  totalRows: number;
  validRows: number;
  result: Record<string, number> | null;
  createdBy: { displayName: string };
};
export const LEAVE_CATEGORIES = [
  { value: "carryover", label: "Phép luỹ kế" },
  { value: "annual", label: "Phép năm" },
  { value: "seniority", label: "Phép thâm niên" },
  { value: "used", label: "Tổng số phép đã sử dụng" },
  { value: "advance", label: "Phép ứng trong tháng" },
];
export const LEAVE_REPORT_FIELDS: string[][] = [
  ["code", "Mã nhân sự", "text"],
  ["fullName", "Tên nhân sự", "text"],
  ["employeeId", "Nhân sự", "set"],
  ["departmentId", "Phòng ban", "set"],
  ["positionId", "Vị trí", "set"],
  ["jobTitleId", "Chức vụ", "set"],
  ["status", "Trạng thái", "set"],
  ["year", "Năm", "number"],
  ...["carryover", "seniority", "annual"].flatMap((key, i) =>
    ["total", "used", "expired", "closing"].map((metric, j) => [
      `${key}.${metric}`,
      `${["Phép lũy kế", "Phép thâm niên", "Phép năm"][i]} ${["tồn đầu", "sử dụng", "hết hạn", "tồn cuối"][j]}`,
      "number",
    ]),
  ),
  ["advance", "Phép ứng", "number"],
  ...["total", "expired", "used", "closing"].map((key, i) => [
    `total.${key}`,
    `Tổng phép ${["tồn đầu", "hết hạn", "sử dụng", "tồn cuối"][i]}`,
    "number",
  ]),
  ["remaining", "Tổng tồn sau ứng", "number"],
  ["periodStart","Ngày bắt đầu","date"],
  ["periodEnd","Ngày kết thúc","date"],
  ["today", "Ngày hiện tại", "date"],
];

export const LEAVE_IMPORT_FIELDS = [
  { value: "code", label: "Mã nhân sự" },
  { value: "date", label: "Ngày" },
  { value: "carryover", label: "Số phép lũy kế được hưởng" },
  { value: "annual", label: "Số phép năm được hưởng" },
  { value: "seniority", label: "Số phép thâm niên được hưởng" },
  { value: "used", label: "Tổng số phép đã sử dụng" },
  { value: "advance", label: "Số phép ứng trong tháng được hưởng" },
];
export type LeaveColumnMapping = { field: string; column: string };

export type LeaveEdit = {
  id: string;
  createdAt: string;
  actor: string;
  changes: {
    category: string;
    date: string;
    field: "amount" | "note";
    before: string | number | null;
    after: string | number | null;
  }[];
};
