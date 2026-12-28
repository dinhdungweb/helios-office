import type { Route } from "next";
import type { AssignmentConfig } from "./assignment-plan";
import { REQUEST_STATUS_LABEL, REQUEST_STATUS_TONE, type RequestStatus } from "./request-format";

export const SHIFT_PLANS_PATH = "/user/attendance/shift-schedule/plans";
export const SHIFT_PLAN_EXPORTS_PATH = "/user/attendance/shift-schedule/plans/export-histories";
export const SHIFT_REGISTRATIONS_PATH = "/user/attendance/shift-schedule/registrations";
export const SHIFT_SETUP_PERMISSION = "permission.attendance-timesheets.manage";

export const PLAN_KINDS = {
  groups: "Phân ca cho phòng ban, vị trí",
  individual: "Phân ca cho cá nhân",
  mobile: "Phân ca lưu động cho cá nhân"
} satisfies Record<AssignmentConfig["kind"], string>;

export const PLAN_CATEGORIES = { regular: "Hành chính", rotating: "Ca kíp" };
export const PLAN_MODES = { weekly: "Lặp theo tuần", fixed: "Theo ngày cố định", cycle: "Lặp theo chu kỳ ngày", range: "Theo khoảng ngày" };

export type SearchOptions = Record<string, { id: string; name: string }[]>;
export type PlanningPage<T> = { items: T[]; total: number; page: number; pageCount: number; limit: number; options?: SearchOptions };
export type PlanApproval = {
  id: string; code: string; status: RequestStatus; round: number; version: number; needsAttention: boolean; decidedAt: string | null;
  steps: { id: string; name: string; status: string; round: number; assignees: { status: string; employee: { id: string; fullName: string } }[] }[];
};

export type PlanRow = Pick<AssignmentConfig, "kind" | "category" | "mode"> & {
  id: string; title: string; active: boolean; from: string; to: string | null; createdAt: string; updatedAt: string; departments: string[]; positions: string[]; jobTitles: string[]; people: string[]; creator: string | null; fileCount: number; autoAttendance: boolean | null; withdrawnAt: string | null; approvalRequest: PlanApproval | null;
};
export type PlanList = PlanningPage<PlanRow> & { counts: Record<keyof typeof PLAN_KINDS | "all" | "pending", number> };

export type Registration = {
  date: string; shiftId: string; code: string; name: string; status: RequestStatus; requestId: string; requestCode: string;
};
export type RegistrationRow = {
  employee: { id: string; code: string; fullName: string; department: { name: string }; position: { name: string } | null };
  entries: Registration[];
};

export function planningMonth(value: string | undefined) {
  if (value && /^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/.test(value)) return value;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" }).format(new Date());
}

export function registrationsByDate(entries: Registration[]) {
  const result = new Map<string, Registration[]>();
  for (const item of entries) {
    const existing = result.get(item.date);
    if (existing) existing.push(item);
    else result.set(item.date, [item]);
  }
  return result;
}

export function shiftPlanStatus({ active, approvalRequest, withdrawnAt }: Pick<PlanRow, "active" | "approvalRequest" | "withdrawnAt">) {
  if (active) return { label: "Đã duyệt", tone: "success" };
  if (withdrawnAt) return { label: REQUEST_STATUS_LABEL.pending, tone: REQUEST_STATUS_TONE.pending };
  if (approvalRequest?.status === "approved") return { label: "Đã thay thế", tone: "neutral" };
  if (approvalRequest?.needsAttention) return { label: "Cần xử lý quy trình", tone: "warning" };
  if (approvalRequest) return { label: REQUEST_STATUS_LABEL[approvalRequest.status], tone: REQUEST_STATUS_TONE[approvalRequest.status] };
  return { label: "Ngừng áp dụng", tone: "neutral" };
}

export function shiftPlanSteps(approval: PlanApproval | null) {
  if (!approval) return "";
  const steps = approval.steps.filter(({ round }) => round === approval.round);
  const active = steps.filter(({ status }) => status === "active");
  return (active.length ? active : steps.slice(-1)).map(({ name }) => name).join(", ");
}


export type PlanHistoryEntry = { id: string; action: string; createdAt: string; actor: string | null; reason: string | null };

// AT-58 theo Trial: Xóa chỉ hiện với phiếu chưa duyệt; phiếu đang áp dụng phải hoàn duyệt trước.
export function canDeleteShiftPlan(plan: Pick<PlanRow, "active" | "approvalRequest">) {
  return !plan.active && plan.approvalRequest?.status !== "approved";
}

// Như Trial: phiếu chờ duyệt sửa được, phiếu đã duyệt hoặc không duyệt phải hoàn duyệt trước.
export function canEditShiftPlan(plan: Pick<PlanRow, "active" | "approvalRequest" | "withdrawnAt">) {
  if (plan.active) return false;
  return plan.approvalRequest ? ["draft", "returned", "pending"].includes(plan.approvalRequest.status) : Boolean(plan.withdrawnAt);
}

export function isRejectedShiftPlan(plan: Pick<PlanRow, "active" | "approvalRequest">) {
  return !plan.active && plan.approvalRequest?.status === "rejected";
}

// A step of the workflow, or a withdrawn slip no workflow is waiting on.
export type PlanDecision = { stepId: string; version: number } | { planId: string; updatedAt: string };

// What this person may decide on the slip now.
export function shiftPlanDecision(plan: Pick<PlanRow, "id" | "active" | "updatedAt" | "withdrawnAt" | "approvalRequest">, employeeId?: string | null): PlanDecision | null {
  if (plan.active) return null;
  if (plan.withdrawnAt) return { planId: plan.id, updatedAt: plan.updatedAt };
  const approval = plan.approvalRequest;
  if (!approval || !employeeId || approval.status !== "pending") return null;
  const step = approval.steps.find(({ status, round, assignees }) => status === "active" && round === approval.round &&
    assignees.some((assignee) => assignee.status === "pending" && assignee.employee.id === employeeId));
  return step ? { stepId: step.id, version: approval.version } : null;
}

export function planningHref(path: string, query: URLSearchParams, changes: Record<string, string | number | undefined>): Route {
  const params = new URLSearchParams(query);
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, String(value));
    else params.delete(key);
  }
  return (params.size ? `${path}?${params}` : path) as Route;
}
