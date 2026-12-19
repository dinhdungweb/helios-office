"use server";
import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";
import type {
  WorkflowAccess, WorkflowRunDetail, WorkflowRunList, WorkflowRunTemplate, WorkflowSettings, WorkflowSettingsInput, WorkflowTemplateDetail, WorkflowTemplateInput, WorkflowTemplateList
} from "./workflows";

type Result<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

async function request<T>(path: string, method = "GET", body?: unknown): Promise<Result<T>> {
  try {
    const token = await getSessionAccessToken();
    const response = await fetch(getApiBaseUrl() + path, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
      cache: "no-store",
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return { ok: false, status: response.status, error: Array.isArray(data.message) ? data.message.join(" ") : data.message ?? `Không thực hiện được thao tác (${response.status}).` };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Thử lại sau." };
  }
}

const id = (value: string) => encodeURIComponent(value);

export async function getWorkflowTemplates(status: "active" | "paused" | "all", q = "") {
  return request<WorkflowTemplateList>(`/workflow-templates?status=${status}${q ? `&q=${encodeURIComponent(q)}` : ""}`);
}
export async function getWorkflowTemplate(templateId: string) {
  return request<WorkflowTemplateDetail>(`/workflow-templates/${id(templateId)}`);
}
export async function saveWorkflowTemplate(input: WorkflowTemplateInput, templateId?: string) {
  const result = await request<WorkflowTemplateDetail>(templateId ? `/workflow-templates/${id(templateId)}` : "/workflow-templates", templateId ? "PATCH" : "POST", input);
  if (result.ok) revalidatePath("/workflow");
  return result;
}
export async function setWorkflowTemplateStatus(templateId: string, status: "active" | "paused", version: number) {
  const result = await request<WorkflowTemplateDetail>(`/workflow-templates/${id(templateId)}/status`, "POST", { status, version });
  if (result.ok) revalidatePath("/workflow");
  return result;
}
export async function deleteWorkflowTemplate(templateId: string, version: number) {
  const result = await request<{ ok: true }>(`/workflow-templates/${id(templateId)}?version=${version}`, "DELETE");
  if (result.ok) revalidatePath("/workflow");
  return result;
}

export async function searchWorkflowOptions(type: "employee" | "department" | "template" | "task", q: string, ids: string[] = []) {
  return request<{ id: string; name: string; code?: string | null; title?: string }[]>(
    `/workflow-runs/options?type=${type}&q=${encodeURIComponent(q)}${ids.length ? `&ids=${encodeURIComponent(ids.join(","))}` : ""}`
  );
}
export async function getWorkflowRuns(params: { status?: string; q?: string; templateId?: string; page?: number }) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== "") query.set(key, String(value)); });
  return request<WorkflowRunList>(`/workflow-runs?${query.toString()}`);
}
export async function getWorkflowRunTemplate(templateId: string) {
  return request<WorkflowRunTemplate>(`/workflow-runs/templates/${id(templateId)}`);
}
export async function createWorkflowRun(input: { templateId: string; title: string; startAt?: string; managerId?: string; followerIds: string[]; formValues: Record<string, unknown>; code?: string }) {
  const result = await request<WorkflowRunDetail>("/workflow-runs", "POST", input);
  if (result.ok) revalidatePath("/apps/work-process-process");
  return result;
}
export async function getWorkflowRun(runId: string) {
  return request<WorkflowRunDetail>(`/workflow-runs/${id(runId)}`);
}
export async function actOnWorkflowTask(runId: string, taskId: string, action: "complete" | "cancel", version: number, note: string) {
  const result = await request<WorkflowRunDetail>(`/workflow-runs/${id(runId)}/tasks/${id(taskId)}/${action}`, "POST", { version, note });
  if (result.ok) revalidatePath("/apps/work-process-process");
  return result;
}
export async function updateWorkflowRunForm(runId: string, version: number, formValues: Record<string, unknown>) {
  return request<WorkflowRunDetail>(`/workflow-runs/${id(runId)}/form`, "PATCH", { version, formValues });
}

// WF-13: Cài đặt quy trình.
export async function getWorkflowAccess() {
  return request<WorkflowAccess>("/workflow-templates/access");
}
export async function getWorkflowSettings() {
  return request<WorkflowSettings>("/workflow-templates/settings");
}
export async function saveWorkflowSettings(input: WorkflowSettingsInput) {
  const result = await request<WorkflowSettings>("/workflow-templates/settings", "PUT", input);
  if (result.ok) revalidatePath("/settings/work-task-settings-process_settings");
  return result;
}
