import type { SearchCondition } from "@/components/attendance/leave-report-search";
import { PLAN_CATEGORIES, PLAN_KINDS, PLAN_MODES, type SearchOptions } from "./shift-planning";
import { REQUEST_STATUS_LABEL } from "./request-format";

// AT-58: conditions offered by the "Tìm kiếm" panel of the three Phân ca pages, named and ordered like Trial.
export type SearchField = { key: string; label: string; kind: "set" | "text" | "number" | "date"; op?: string; ops?: string[]; options?: { value: string; label: string }[] };

const fromLabels = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));
const choices = (options: SearchOptions | undefined, key: string) => (options?.[key] ?? []).map(({ id, name }) => ({ value: id, label: name }));
const TODAY: SearchField = { key: "today", label: "Ngày hiện tại", kind: "date" };

export const planSearchFields = (options?: SearchOptions): SearchField[] => [
  { key: "id", label: "ID phân ca làm việc", kind: "text", op: "eq" },
  { key: "title", label: "Tiêu đề", kind: "text" },
  { key: "kind", label: "Kiểu phân ca", kind: "set", options: fromLabels(PLAN_KINDS) },
  { key: "category", label: "Loại ca", kind: "set", options: fromLabels(PLAN_CATEGORIES) },
  { key: "departmentId", label: "Phòng ban", kind: "set", options: choices(options, "departmentId") },
  { key: "positionId", label: "Vị trí", kind: "set", options: choices(options, "positionId") },
  { key: "jobTitleId", label: "Chức vụ", kind: "set", options: choices(options, "jobTitleId") },
  { key: "employeeId", label: "Nhân sự", kind: "set", options: choices(options, "employeeId") },
  { key: "mode", label: "Phân công", kind: "set", options: fromLabels(PLAN_MODES) },
  { key: "interval", label: "Khoảng ngày", kind: "number" },
  { key: "from", label: "Từ ngày", kind: "date" },
  { key: "to", label: "Đến ngày", kind: "date" },
  { key: "createdAt", label: "Ngày tạo", kind: "date" },
  { key: "status", label: "Trạng thái", kind: "set", options: [...fromLabels(REQUEST_STATUS_LABEL), { value: "withdrawn", label: "Đã hoàn duyệt" }] },
  { key: "dueAt", label: "Thời hạn duyệt", kind: "date" },
  { key: "approverId", label: "Người duyệt", kind: "set", options: choices(options, "approverId") },
  { key: "creatorId", label: "Người tạo", kind: "set", options: choices(options, "creatorId") },
  { key: "source", label: "Loại phân ca", kind: "set", options: [{ value: "api", label: "API" }, { value: "import", label: "Import" }, { value: "normal", label: "Thường" }] },
  { key: "autoAttendance", label: "Tự động chấm công", kind: "set", options: [{ value: "yes", label: "Có" }, { value: "no", label: "Không" }] },
  { key: "fileCount", label: "Số lượng file đính kèm", kind: "number" },
  TODAY
];
export const PLAN_SEARCH_DEFAULTS = ["id", "kind", "category", "departmentId", "positionId", "jobTitleId"];

export const registrationSearchFields = (options?: SearchOptions): SearchField[] => [
  { key: "fullName", label: "Họ và tên", kind: "text" },
  { key: "departmentId", label: "Phòng ban", kind: "set", options: choices(options, "departmentId") },
  { key: "positionId", label: "Vị trí", kind: "set", options: choices(options, "positionId") },
  { key: "shiftId", label: "Phân ca", kind: "set", options: choices(options, "shiftId") },
  TODAY
];
export const REGISTRATION_SEARCH_DEFAULTS = ["departmentId", "positionId", "shiftId"];

export const SCHEDULE_SHORTCUTS = "attendance.shift-schedule.shortcuts";
export const scheduleSearchFields = (options?: SearchOptions): SearchField[] => [
  { key: "templateId", label: "Loại bảng công", kind: "set", ops: ["in", "not_in"], options: choices(options, "templateId") },
  { key: "code", label: "Mã NV", kind: "text" },
  { key: "fullName", label: "Họ và tên", kind: "text" },
  { key: "departmentId", label: "Phòng ban", kind: "set", options: choices(options, "departmentId") },
  { key: "positionId", label: "Vị trí", kind: "set", options: choices(options, "positionId") },
  { key: "jobTitleId", label: "Chức vụ", kind: "set", options: choices(options, "jobTitleId") },
  { key: "shiftId", label: "Phân ca", kind: "set", options: choices(options, "shiftId") },
  TODAY
];

export type { SearchCondition };
