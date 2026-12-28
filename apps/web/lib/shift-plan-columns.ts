import type { ListColumn } from "@/components/attendance/attendance-list-layout";
import { formatDate } from "./request-format";
import { PLAN_CATEGORIES, PLAN_KINDS, PLAN_MODES, shiftPlanStatus, shiftPlanSteps, type PlanRow } from "./shift-planning";

export type PlanColumn = ListColumn & { defaultHidden?: boolean; value: (row: PlanRow) => string | number };

const join = (values: string[]) => values.join(", ") || "--";
const approvers = (row: PlanRow) => row.approvalRequest?.steps.filter((step) => step.round === row.approvalRequest?.round)
  .flatMap(({ assignees }) => assignees) ?? [];

export const PLAN_COLUMNS: PlanColumn[] = [
  { key: "title", label: "Tiêu đề", width: 400, required: true, sort: "title", value: (row) => row.title },
  { key: "kind", label: "Kiểu phân ca", width: 220, sort: "kind", value: (row) => PLAN_KINDS[row.kind] },
  { key: "category", label: "Loại ca", width: 110, sort: "category", value: (row) => PLAN_CATEGORIES[row.category] },
  { key: "from", label: "Từ ngày", width: 110, sort: "from", value: (row) => formatDate(row.from) },
  { key: "to", label: "Đến ngày", width: 110, sort: "to", value: (row) => row.to ? formatDate(row.to) : "--" },
  { key: "active", label: "Trạng thái", width: 114, sort: "active", value: (row) => shiftPlanStatus(row).label },
  { key: "step", label: "Bước duyệt", width: 200, value: (row) => shiftPlanSteps(row.approvalRequest) || "--" },
  { key: "createdAt", label: "Ngày tạo", width: 110, sort: "createdAt", value: (row) => formatDate(row.createdAt) },
  { key: "departments", label: "Phòng ban", width: 403, value: (row) => join(row.departments) },
  { key: "id", label: "ID phân ca", width: 150, defaultHidden: true, value: (row) => row.id },
  { key: "positions", label: "Vị trí", width: 120, defaultHidden: true, value: (row) => join(row.positions) },
  { key: "jobTitles", label: "Chức vụ", width: 120, defaultHidden: true, value: (row) => join(row.jobTitles) },
  { key: "people", label: "Nhân sự", width: 160, defaultHidden: true, value: (row) => join(row.people) },
  { key: "mode", label: "Phân công", width: 140, sort: "mode", defaultHidden: true, value: (row) => PLAN_MODES[row.mode] },
  { key: "reviewers", label: "Danh sách người duyệt", width: 180, defaultHidden: true, value: (row) => join([...new Set(approvers(row).map(({ employee }) => employee.fullName))]) },
  { key: "approvedBy", label: "Người đã duyệt", width: 145, defaultHidden: true, value: (row) => join([...new Set(approvers(row).filter(({ status }) => status === "approved").map(({ employee }) => employee.fullName))]) },
  { key: "approvedAt", label: "Ngày duyệt", width: 110, defaultHidden: true, value: (row) => row.approvalRequest?.decidedAt ? formatDate(row.approvalRequest.decidedAt) : "--" },
  { key: "creator", label: "Người tạo", width: 125, defaultHidden: true, value: (row) => row.creator ?? "--" },
  { key: "autoAttendance", label: "Tự động chấm công", width: 150, defaultHidden: true, value: (row) => row.autoAttendance === null ? "--" : row.autoAttendance ? "Có" : "Không" },
  { key: "fileCount", label: "Số tệp đính kèm", width: 135, defaultHidden: true, value: (row) => row.fileCount }
];
