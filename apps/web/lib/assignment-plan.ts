export type PlanCondition = { field: string; operator: string; values: string[] };
export type AssignmentRow = { id: string; employeeIds: string[]; date: string; slots: Record<string, string[]>; departmentId?: string; positionId?: string; autoAttendance?: boolean };
export type AssignmentConfig = { kind: "groups" | "individual" | "mobile"; category: "regular" | "rotating"; mode: "weekly" | "fixed" | "cycle" | "range"; from: string; to: string | null; cycle: number; conditions: PlanCondition[][]; rows: AssignmentRow[]; fileIds: string[] };
export const ATTACHMENT_TYPES = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp";
export type AssignmentFile = { id: string; fileName: string; size: number };
export type AssignmentOptions = { employees: Array<{ id: string; code: string; attendanceCode?: string | null; fullName: string; department: { id: string; name: string }; position: { id: string; name: string } | null }>; departments: Array<{ id: string; code?: string; name: string }>; positions: Array<{ id: string; name: string }>; jobTitles: Array<{ id: string; name: string }> };
export type AssignmentSaved = { active: boolean; id: string; title: string; updatedAt: string; config: AssignmentConfig; files: AssignmentFile[] };
export const ASSIGNMENT_FIELDS = [
  { value: "departmentId", label: "Phòng ban", type: "departments" }, { value: "positionId", label: "Vị trí", type: "positions" }, { value: "jobTitleId", label: "Chức vụ", type: "jobTitles" }, { value: "managerId", label: "Quản lý trực tiếp", type: "employees" },
  { value: "code", label: "Mã NS", type: "text" }, { value: "attendanceCode", label: "Mã chấm công", type: "text" }, { value: "fullName", label: "Họ và tên", type: "text" }, { value: "status", label: "Trạng thái", type: "status" }, { value: "employeeType", label: "Loại nhân sự", type: "text" },
  { value: "startDate", label: "Ngày vào", type: "date" }, { value: "officialStartDate", label: "Ngày chính thức", type: "date" }, { value: "endDate", label: "Ngày nghỉ việc", type: "date" }
];
export const DATE_OPERATORS = [
 { value: "eq", label: "bằng" }, { value: "before", label: "trước ngày" }, { value: "after", label: "sau ngày" }, { value: "between", label: "trong khoảng" }, { value: "past", label: "trước hiện tại" }, { value: "today", label: "là hôm nay" }, { value: "future", label: "sau ngày hiện tại" },
 ...[ ["week", "tuần"], ["month", "tháng"], ["year", "năm"] ].flatMap(([value, label]) => [ { value: `previous_${value}`, label: `trong ${label} trước` }, { value: `current_${value}`, label: `trong ${label} hiện tại` }, { value: `next_${value}`, label: `trong ${label} sau` } ]), { value: "any", label: "không áp dụng" }
];
