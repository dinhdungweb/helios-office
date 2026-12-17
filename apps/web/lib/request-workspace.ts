import type { RequestBox, RequestListItem, RequestStatus } from "@/lib/request-format";
import { formatDate, formatDays, requestRange, REQUEST_STATUS_LABEL, REQUEST_TYPE_OPTIONS } from "@/lib/request-format";

export const requestsPath = "/user/requests";
export const personalRequestsPath = "/user?customMenu=approval-approval";
export const requestViews = [
  { value: "full", label: "Mặc định" },
  { value: "slide", label: "Trượt qua" },
  { value: "split", label: "Chia đôi" }
] as const;
export const requestSorts = [
  { value: "end", label: "Ngày kết thúc mới nhất", sort: "toDate", order: "desc" },
  { value: "newest", label: "Ngày tạo mới nhất", sort: "createdAt", order: "desc" },
  { value: "oldest", label: "Ngày tạo cũ nhất", sort: "createdAt", order: "asc" },
  { value: "start", label: "Ngày bắt đầu gần nhất", sort: "fromDate", order: "desc" }
] as const;

const queryKeys = ["box", "status", "group", "type", "q", "year", "created", "department", "position", "labels", "match", "page", "view", "sort", "cols", "request", "tab"] as const;
export type RequestParams = Partial<Record<(typeof queryKeys)[number] | "context", string>>;
export type RequestTabName = RequestBox | "waiting" | "approved" | "not_approved";
export const requestTypes = [...REQUEST_TYPE_OPTIONS, { type: "payroll_cycle", label: "Duyệt bảng lương" }];
const statuses: RequestStatus[] = ["draft", "pending", "returned", "approved", "rejected", "cancelled"];

export function requestUrl(params: RequestParams, overrides: RequestParams = {}) {
  const values = { ...params, ...overrides };
  const query = new URLSearchParams();
  const personal = values.context === "personal";
  if (personal) query.set("customMenu", "approval-approval");
  for (const key of queryKeys) {
    if (typeof values[key] === "string" && values[key]) query.set(key, values[key]);
  }
  const path = personal ? "/user" : requestsPath;
  return query.size ? `${path}?${query}` as const : requestsPath;
}

export function requestDetailUrl(id: string, tab: "detail" | "workflow", back: string) {
  const search = new URLSearchParams({ id, tab, back });
  return `/user/requests/detail?${search}` as const;
}

export function requestBackUrl(back?: string) {
  const personal = typeof back === "string" && back.startsWith("/user?") &&
    new URLSearchParams(back.slice(6)).get("customMenu") === "approval-approval";
  if (typeof back === "string" && (personal || back.startsWith(`${requestsPath}?`))) {
    const search = new URLSearchParams(back.slice(back.indexOf("?") + 1));
    const params = Object.fromEntries(queryKeys.map((key) => [key, search.get(key) ?? undefined]));
    return requestUrl(params, { context: personal ? "personal" : undefined, request: undefined, tab: undefined });
  }
  return requestsPath;
}

export function isPersonalRequestUrl(back: string) {
  return requestBackUrl(back).startsWith(personalRequestsPath);
}

export function requestCreateUrl(type: string, id: string | undefined, back: string) {
  const search = new URLSearchParams({ type, back: requestBackUrl(back) });
  if (id) search.set("id", id);
  return `/user/requests/new?${search}` as const;
}

export function requestYear() {
  return Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }).format(new Date()));
}

export function requestView(value?: string) {
  return requestViews.find((view) => view.value === value)?.value ?? "full";
}

function filterDate(value?: string) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? undefined : value;
}

export const requestLabelIds = (value?: string) => typeof value === "string" ? [...new Set(value.split(","))].filter((id) => /^[A-Za-z0-9_-]{1,64}$/.test(id)).slice(0, 100) : [];

export function cleanRequestFilters(raw: RequestParams) {
  const year = Number(raw.year);
  const page = Number(raw.page);
  const text = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) || undefined : undefined;
  return {
    year: Number.isInteger(year) && year >= 1900 && year <= 9998 ? year : requestYear(),
    page: Number.isSafeInteger(page) && page >= 1 && page <= 100_000 ? page : 1,
    sort: requestSorts.find((entry) => entry.value === raw.sort) ?? requestSorts[0],
    type: requestTypes.find((entry) => entry.type === raw.type)?.type,
    status: statuses.find((value) => value === raw.status),
    statusGroup: raw.group === "not_approved" ? "not_approved" as const : undefined,
    q: text(raw.q, 200), created: filterDate(raw.created),
    department: text(raw.department, 160), position: text(raw.position, 160),
    labels: requestLabelIds(raw.labels).join(",") || undefined, labelMatch: raw.match === "all" ? "all" as const : undefined
  };
}

export type RequestColumn = {
  id: string;
  label: string;
  width: number;
  optional?: boolean;
  required?: boolean;
  value: (row: RequestListItem) => string | null | undefined;
};

export const requestColumns: RequestColumn[] = [
  { id: "creator", label: "Người tạo", width: 82, value: (row: RequestListItem) => row.requester.fullName },
  { id: "employeeCode", label: "Mã NV", width: 132, value: (row: RequestListItem) => row.requester.code },
  { id: "name", label: "Họ và tên", width: 183, required: true, value: (row: RequestListItem) => row.requester.fullName },
  { id: "status", label: "Trạng thái", width: 103, value: (row: RequestListItem) => requestDisplayStatus(row) },
  { id: "approverOpinion", label: "Ý kiến người duyệt", width: 240, value: (row: RequestListItem) => row.approverOpinion },
  { id: "workflow", label: "Bước duyệt", width: 119, value: (row: RequestListItem) => row.currentStep?.name ?? requestDisplayStatus(row) },
  { id: "type", label: "Loại đơn", width: 160, value: (row: RequestListItem) => row.typeLabel },
  { id: "department", label: "Phòng ban", width: 235, value: (row: RequestListItem) => row.requester.department?.name },
  { id: "position", label: "Vị trí", width: 215, value: (row: RequestListItem) => row.requester.position?.name },
  { id: "reason", label: "Lý do", width: 215, value: (row: RequestListItem) => row.reason },
  { id: "created", label: "Ngày tạo", width: 120, value: (row: RequestListItem) => formatDate(row.createdAt) },
  { id: "approvers", label: "Người duyệt", width: 185, optional: true, value: (row: RequestListItem) => row.approvers?.join(", ") },
  { id: "from", label: "Ngày bắt đầu", width: 120, optional: true, value: (row: RequestListItem) => formatDate(row.fromDate) },
  { id: "to", label: "Ngày kết thúc", width: 120, optional: true, value: (row: RequestListItem) => formatDate(row.toDate) },
  { id: "dates", label: "Chi tiết ngày", width: 210, optional: true, value: (row: RequestListItem) =>
    row.dates?.length ? row.dates.map(formatDate).join(", ") : requestRange(row) },
  { id: "quantity", label: "Thời lượng", width: 112, optional: true, value: (row: RequestListItem) =>
    row.quantity == null ? "" : row.unit === "day" ? formatDays(row.quantity) : row.unit === "hour" ? `${row.quantity} giờ` : String(row.quantity) },
  { id: "deadline", label: "Thời hạn duyệt", width: 130, optional: true, value: (row: RequestListItem) => formatDate(row.currentStep?.dueAt) },
  { id: "jobTitle", label: "Chức vụ", width: 170, optional: true, value: (row: RequestListItem) => row.requester.jobTitle?.name },
  { id: "code", label: "Mã đơn", width: 163, optional: true, value: (row: RequestListItem) => row.code },
  { id: "title", label: "Tiêu đề", width: 240, optional: true, value: (row: RequestListItem) => row.title }
];


export function requestDisplayStatus(row: RequestListItem) {
  return row.status === "pending" && Boolean(row.progress?.completed || row.currentStep?.assignees.some(({ status }) => status === "approved"))
    ? "Đang duyệt" : REQUEST_STATUS_LABEL[row.status];
}
