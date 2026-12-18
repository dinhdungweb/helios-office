import type { EmployeeFieldDefinition } from "./employee-fields";

// WF-01..WF-06: shapes returned by /workflow-templates and /workflow-runs.
export const WORKFLOW_FIELD_WIDTHS = [25, 33, 50, 67, 75, 100] as const;
export type WorkflowField = EmployeeFieldDefinition & { id: string; alias: string; width: (typeof WORKFLOW_FIELD_WIDTHS)[number] };
export type WorkflowTaskNode = { id: string; type: "task"; name: string; assigneeIds: string[]; duration: number; unit: "hour" | "day"; description: string };
export type WorkflowDefinition = {
  form: { name: string; alias: string; fields: WorkflowField[] };
  manager: { mode: "creator" | "employees"; employeeIds: string[] };
  allowManagerChange: boolean;
  followerIds: string[];
  nodes: WorkflowTaskNode[];
};
export type ReferenceLabels = { employees: Record<string, string>; departments: Record<string, string> };

export type WorkflowTemplateSummary = {
  id: string; code: string | null; name: string; groupName: string; status: "active" | "paused"; description: string; version: number;
  stepCount: number; fieldCount: number; createdAt: string; updatedAt: string; createdBy: string | null; updatedBy: string | null;
  runCount: number; completedCount: number; cancelledCount: number; lastRunAt: string | null;
};
export type WorkflowTemplateList = { items: WorkflowTemplateSummary[]; counts: { active: number; paused: number; all: number } };
export type WorkflowTemplateDetail = WorkflowTemplateSummary & {
  definition: WorkflowDefinition;
  referenceLabels: ReferenceLabels;
  runs: { id: string; code: string; title: string; status: WorkflowRunStatus; templateVersion: number; startAt: string; createdAt: string }[];
  monthly: { month: string; total: number }[];
};
export type WorkflowTemplateInput = { code: string; name: string; groupName: string; status: "active" | "paused"; description: string; definition: WorkflowDefinition; version?: number };

export type WorkflowRunStatus = "running" | "completed" | "cancelled";
export type WorkflowTaskStatus = "waiting" | "doing" | "done" | "cancelled" | "skipped";
export type WorkflowRunSummary = {
  id: string; code: string; title: string; status: WorkflowRunStatus; template: { id: string; name: string; code: string | null }; progress: number;
  managerId: string; assigneeIds: string[]; startAt: string; endAt: string | null; finishedAt: string | null; createdAt: string;
};
export type WorkflowRunList = { items: WorkflowRunSummary[]; total: number; page: number; pageSize: number; referenceLabels: ReferenceLabels };
export type WorkflowRunTask = {
  id: string; nodeId: string; sortOrder: number; name: string; assigneeIds: string[]; status: WorkflowTaskStatus;
  startedAt: string | null; dueAt: string | null; finishedAt: string | null; finishedById: string | null; note: string; canAct: boolean;
};
export type WorkflowRunDetail = {
  id: string; code: string; title: string; status: WorkflowRunStatus; version: number; template: { id: string; name: string; code: string | null; groupName: string };
  templateVersion: number; definition: WorkflowDefinition; formValues: Record<string, unknown>; managerId: string; followerIds: string[]; createdById: string;
  startAt: string; endAt: string | null; finishedAt: string | null; createdAt: string; progress: number; tasks: WorkflowRunTask[];
  events: { id: string; taskId: string | null; actorId: string | null; action: "create" | "complete" | "cancel" | "form"; note: string; createdAt: string }[];
  canManage: boolean; canEditForm: boolean; referenceLabels: ReferenceLabels;
};
export type WorkflowRunTemplate = { id: string; code: string | null; name: string; description: string; version: number; definition: WorkflowDefinition; referenceLabels: ReferenceLabels; codeEditable: boolean };
export type WorkflowAccess = { admin: boolean; creator: boolean };
export type WorkflowCodePolicy = { enabled: boolean; pattern: string; next: number; allowManual: boolean };
export type WorkflowSettingsInput = { creatorIds: string[]; code: WorkflowCodePolicy; allowRevokeSigning: boolean };
export type WorkflowSettings = WorkflowSettingsInput & { referenceLabels: ReferenceLabels };

// Trial's words for each state.
export const RUN_STATUS_LABEL: Record<WorkflowRunStatus, string> = { running: "Đang thực hiện", completed: "Hoàn thành", cancelled: "Hủy" };
export const TASK_STATUS_LABEL: Record<WorkflowTaskStatus, string> = { waiting: "Chưa thực hiện", doing: "Đang thực hiện", done: "Hoàn thành", cancelled: "Hủy", skipped: "Chưa thực hiện" };
export const UNIT_LABEL = { hour: "Giờ", day: "Ngày" } as const;

export function workflowAlias(name: string) {
  const slug = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 50);
  return !slug ? "truong" : /^[0-9]/.test(slug) ? `f_${slug}`.slice(0, 50) : slug;
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "--";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "--";
  const parts = new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

export function formatShortDateTime(value: string | null | undefined) {
  const full = formatDateTime(value);
  return full === "--" ? full : `${full.slice(11, 16)} ${full.slice(0, 10)}`;
}
