"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { getRequestParticipants } from "@/lib/request-api";
import type { RequestCatalogDraft, RequestCatalogItem, RequestCatalogKind, RequestCatalogTargets, RequestLabel, OvertimeReasonCatalog, OvertimeReasonTargets, OvertimeRules, RequestRules, RequestSettings, ReasonDraft, OvertimeAllowance, OvertimeCompensationPolicy, OvertimeLimits, RequestCloudFile, RequestFormField, RequestList, RequestRelatedItem, ShiftExchangeOptions } from "@/lib/request-format";
import type { Delegation, DelegationPerson, LeavePreview, LeaveRange, LeaveReason, LeaveReasonCatalog, LeaveType, RequestCreationResult, RequestCreationTarget, RequestDetail, RequestOptions, WorkRegimeReason } from "@/lib/request-format";

// Server actions of the "Đơn từ" module. Every result carries the API's own reason when it refuses.

export type ActionResult<T = unknown> = { ok: true; data: T } | { ok: false; error: string };

async function call<T>(path: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", body?: unknown): Promise<ActionResult<T>> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store"
    });
    if (!response.ok) {
      const errorBody = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
      const message = Array.isArray(errorBody?.message) ? errorBody.message.join(". ") : errorBody?.message;
      if (response.status === 403 && !message) return { ok: false, error: "Tài khoản hiện tại không có quyền làm việc này." };
      return { ok: false, error: response.status >= 500 || !message ? "Không thực hiện được. Vui lòng thử lại sau." : message };
    }
    return { ok: true, data: (await response.json().catch(() => null)) as T };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại sau." };
  }
}

function refresh(id?: string) {
  revalidatePath("/user");
  revalidatePath("/user/requests");
  if (id) revalidatePath("/user/requests/detail");
}

export type LeaveFormInput = { leaveTypeCode: string; ranges: LeaveRange[]; reason?: string };

export async function previewLeaveAction(input: LeaveFormInput & { requestId?: string; employeeId?: string }) {
  return call<LeavePreview>("/leave-requests/preview", "POST", input);
}

export async function requestCreationTargetsAction(query = "") {
  return call<{ allowed: boolean; types: string[]; employees: RequestCreationTarget[] }>(`/requests/creation-targets?q=${encodeURIComponent(query)}`, "GET");
}

export async function requestCloudFilesAction(query: string) {
  return call<RequestCloudFile[]>(`/requests/cloud-files?q=${encodeURIComponent(query)}`, "GET");
}

export async function requestFormFieldsAction(type: string) {
  return call<{ fields: RequestFormField[]; canManage: boolean }>(`/request-form-fields/${encodeURIComponent(type)}`, "GET");
}

export async function saveRequestFormFieldsAction(type: string, fields: RequestFormField[]) {
  return call<RequestFormField[]>(`/request-form-fields/${encodeURIComponent(type)}`, "PUT", { fields });
}

export async function searchRequestRelationsAction(query: string) {
  return call<RequestList>(`/requests?box=mine&limit=15&q=${encodeURIComponent(query.trim().slice(0, 120))}`, "GET");
}

export async function readRequestRelationsAction(ids: string[]) {
  const unique = [...new Set(ids)].filter((id) => typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id)).slice(0, 10);
  const requests = await Promise.all(unique.map((id) => call<RequestRelatedItem>(`/requests/${encodeURIComponent(id)}`, "GET")));
  return requests.flatMap((result) => result.ok ? [{ id: result.data.id, code: result.data.code, title: result.data.title }] : []);
}

export async function workRegimeReasonsAction() {
  return call<WorkRegimeReason[]>("/work-regime-reasons", "GET");
}

export async function saveWorkRegimeReasonsAction(reasons: WorkRegimeReason[]) {
  const result = await call<WorkRegimeReason[]>("/work-regime-reasons", "PUT", { reasons });
  if (result.ok) revalidatePath("/user/requests/new");
  return result;
}

export async function createRequestOnBehalfAction(input: { type: string; employeeIds: string[]; payload: object; followerIds: string[]; submit: boolean }) {
  const result = await call<RequestCreationResult[]>("/requests/on-behalf", "POST", input);
  if (result.ok) refresh();
  return result;
}

export async function submitRequestsOnBehalfAction(requestIds: string[]) {
  const result = await call<RequestCreationResult[]>("/requests/on-behalf/submit", "POST", { requestIds });
  if (result.ok) refresh();
  return result;
}

export async function saveLeaveRequestAction(input: { requestId?: string; version?: number; payload: LeaveFormInput; followerIds: string[]; submit: boolean }) {
  return saveRequestAction({ ...input, type: "leave" });
}

// Creates (or edits, then optionally submits) a request of any type; the API's handler checks the payload.
export async function saveRequestAction(input: { type: string; requestId?: string; version?: number; payload: object; followerIds: string[]; submit: boolean }) {
  if (input.requestId) {
    const updated = await call<RequestDetail>(`/requests/${input.requestId}`, "PATCH", { payload: input.payload, followerIds: input.followerIds, version: input.version });
    if (!updated.ok || !input.submit) {
      refresh(input.requestId);
      return updated;
    }
    const submitted = await call<RequestDetail>(`/requests/${input.requestId}/submit`, "POST");
    refresh(input.requestId);
    return submitted;
  }
  const created = await call<RequestDetail>("/requests", "POST", { type: input.type, payload: input.payload, followerIds: input.followerIds, submit: input.submit });
  refresh();
  return created;
}

// LV-18 → LV-20: my shift, holiday and recorded punches on a date, and the shifts I may change to.
export async function requestOptionsAction(date: string, employeeId?: string) {
  const query = new URLSearchParams({ date });
  if (employeeId) query.set("employeeId", employeeId);
  return call<RequestOptions>(`/attendance-requests/options?${query}`, "GET");
}

export async function shiftExchangeOptionsAction(date: string, employeeId: string) {
  const query = new URLSearchParams({ date });
  if (employeeId) query.set("employeeId", employeeId);
  return call<ShiftExchangeOptions>(`/attendance-requests/swap-options?${query}`, "GET");
}

export async function requestSettingsAction() {
  return call<RequestSettings>("/attendance-requests/overtime-policy", "GET");
}

export async function saveRequestSettingsAction({ policy, limits, rules, general }: { policy: OvertimeCompensationPolicy | null; limits: OvertimeLimits; rules: OvertimeRules; general: RequestRules }) {
  return call<RequestSettings>("/attendance-requests/overtime-policy", "PUT", { enabled: Boolean(policy), ...policy, limits, rules, general });
}

export async function requestSettingsHistoryAction(_id: string, query: import("./employment-reason-actions").EmploymentReasonHistoryQuery) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
  return call<import("./employment-reason-actions").EmploymentReasonHistory>(`/attendance-requests/overtime-policy/history?${params}`, "GET");
}

// LV-38: which requests can be created and what their forms ask for.
export async function requestFormRulesAction() {
  return call<RequestRules>("/attendance-requests/form-rules", "GET");
}

export async function overtimeAllowanceAction(date: string, employeeId?: string) {
  const query = new URLSearchParams({ date });
  if (employeeId) query.set("employeeId", employeeId);
  return call<OvertimeAllowance>(`/attendance-requests/overtime-allowance?${query}`, "GET");
}

export async function submitRequestAction(id: string) {
  const result = await call<RequestDetail>(`/requests/${id}/submit`, "POST");
  refresh(id);
  return result;
}

export async function recallRequestAction(id: string) {
  const result = await call<RequestDetail>(`/requests/${id}/recall`, "POST");
  refresh(id);
  return result;
}

export async function cancelRequestAction(id: string, reason?: string) {
  const result = await call<RequestDetail>(`/requests/${id}/cancel`, "POST", { reason });
  refresh(id);
  return result;
}

export async function decideRequestAction(input: { stepId: string; action: "approve" | "reject" | "return"; reason?: string; version?: number; requestId: string; approvalInput?: {overtime:Array<{date:string;fromTime:string;toTime:string;compensationMode:"work"|"leave"}>} }) {
  const result =
    input.action === "return"
      ? await call<RequestDetail>(`/approvals/${input.stepId}/return`, "POST", { reason: input.reason ?? "", version: input.version })
      : await call<RequestDetail>(`/approvals/${input.stepId}/decision`, "POST", { action: input.action, reason: input.reason, version: input.version, approvalInput:input.approvalInput });
  refresh(input.requestId);
  return result;
}

export async function finalRequestDecisionAction(id: string, action: "approve" | "reject", version: number, reason?: string, approvalInput?: {overtime:Array<{date:string;fromTime:string;toTime:string;compensationMode:"work"|"leave"}>}) {
  const result = await call<RequestDetail>(`/requests/${id}/final-decision`, "POST", { action, version, reason, approvalInput });
  refresh(id);
  return result;
}

export async function commentRequestAction(id: string, body: string, bodyHtml?: string, uploads?: FormData): Promise<ActionResult> {
  const path = `/requests/${encodeURIComponent(id)}/comments`;
  if (!uploads) {
    const result = await call(path, "POST", { body, bodyHtml });
    if (result.ok) refresh(id);
    return result;
  }
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  const files = uploads.getAll("files");
  const data = new FormData();
  let total = 0;
  for (const file of files) {
    if (!(file instanceof File) || !file.size || files.length > 5 || (total += file.size) > 10 * 1024 * 1024) {
      return { ok: false, error: "Chọn tối đa 5 tệp có nội dung, tổng dung lượng không quá 10 MB." };
    }
    data.append("files", file);
  }
  data.set("body", body);
  if (bodyHtml) data.set("bodyHtml", bodyHtml);
  try {
    const response = await fetch(getApiBaseUrl() + path, {
      method: "POST", headers: { Authorization: `Bearer ${token}` }, body: data, cache: "no-store"
    });
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      const message = Array.isArray(result?.message) ? result.message.join(". ") : result?.message;
      return { ok: false, error: response.status < 500 && message || "Không gửi được thảo luận. Hãy thử lại." };
    }
    refresh(id);
    return { ok: true, data: null };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Hãy thử lại." };
  }
}

export async function adjustBalanceAction(input: { employeeId: string; leaveTypeId: string; year: number; amount: number; reason: string }) {
  const result = await call("/leave-balances/adjust", "POST", input);
  revalidatePath("/user/requests/settings/balances");
  return result;
}

type LeaveReasonFields = Omit<LeaveReason, "id" | "code" | "symbol" | "createdAt" | "updatedAt" | "creatorName" | "updaterName" | "system">;
export type LeaveTypeInput = Partial<LeaveReasonFields> & { symbol?: string };

export async function saveLeaveTypeAction(id: string | null, input: LeaveTypeInput) {
  const result = id ? await call<LeaveType>(`/leave-types/${id}`, "PATCH", input) : await call<LeaveType>("/leave-types", "POST", input);
  revalidatePath("/user/requests/settings/leave-types");
  return result;
}

export async function getLeaveReasonCatalogAction() {
  return call<LeaveReasonCatalog>("/leave-types/catalog", "GET");
}

// LV-37: the reasons the person I am creating a request for may use.
export async function getLeaveTypeOptionsAction(employeeId: string) {
  return call<LeaveType[]>(`/leave-types/options?${new URLSearchParams({ employeeId })}`, "GET");
}

export async function getLeaveTypeHistoryAction(id: string, query: import("./employment-reason-actions").EmploymentReasonHistoryQuery) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
  return call<import("./employment-reason-actions").EmploymentReasonHistory>(`/leave-types/${encodeURIComponent(id)}/history?${params}`, "GET");
}

export async function deleteLeaveTypeAction(id: string) {
  const result = await call(`/leave-types/${id}`, "DELETE");
  revalidatePath("/user/requests/settings/leave-types");
  return result;
}

// AU-21: delegation of approvals.
export type DelegationInput = { delegatorId?: string; delegateId: string; fromDate: string; toDate: string; requestTypes: string[]; note?: string };

export async function searchDelegatesAction(q: string) {
  return call<DelegationPerson[]>(`/directory?purpose=delegation&q=${encodeURIComponent(q)}`, "GET");
}

export async function createDelegationAction(input: DelegationInput) {
  const result = await call<Delegation>("/delegations", "POST", input);
  revalidatePath("/user/requests/delegations");
  return result;
}

export async function endDelegationAction(id: string) {
  const result = await call<Delegation>(`/delegations/${id}`, "PATCH", { status: "ended" });
  revalidatePath("/user/requests/delegations");
  return result;
}

export async function cancelDelegationAction(id: string) {
  const result = await call<Delegation>(`/delegations/${id}`, "DELETE");
  revalidatePath("/user/requests/delegations");
  return result;
}

export async function requestParticipantsAction() {
  return getRequestParticipants();
}

export async function forwardApprovalAction(stepId: string, employeeId: string, version: number) {
  const result = await call(`/approvals/${encodeURIComponent(stepId)}/forward`, "POST", { employeeId, version });
  refresh("detail");
  return result;
}

export async function updateRequestFollowersAction(id: string, employeeIds: string[], version: number) {
  const result = await call(`/requests/${encodeURIComponent(id)}/followers`, "PATCH", { employeeIds, version });
  refresh(id);
  return result;
}

export async function bulkApprovalAction(action: "approve" | "reject", items: { stepId: string; version: number }[], reason?: string) {
  const result = await call<Array<{ stepId: string; ok: true; requestId: string } | { stepId: string; ok: false; status: number; reason: string }>>(
    "/approvals/bulk", "POST", { action, items, reason }
  );
  refresh("detail");
  return result;
}

export async function overtimeReasonTargetsAction() {
  return call<OvertimeReasonTargets>("/attendance-requests/overtime-reasons/targets", "GET");
}

export async function createOvertimeReasonAction(dto: ReasonDraft) {
  return call<{ id: string; name: string; active: boolean; requiredPunches: boolean }>("/attendance-requests/overtime-reasons", "POST", dto);
}

type CatalogBase=import("./employment-reason-actions").EmploymentReasonCatalog;
export type AbsenceReasonInput=import("./employment-reason-actions").EmploymentReasonInput & {
  maximum:number|null;period:"week"|"month"|"year";paid:boolean;requiredPunches:boolean;
};
export type AbsenceReasonCatalog=Omit<CatalogBase,"items">&{items:Array<CatalogBase["items"][number]&AbsenceReasonInput>};
const absencePath="/attendance-requests/absence-reasons";
export async function getAbsenceCatalogAction(){return call<AbsenceReasonCatalog>(absencePath,"GET");}
export async function saveAbsenceReasonAction(input:AbsenceReasonInput,id?:string,version?:number){
  return call<{id:string;version:number}>(absencePath+(id?"/"+encodeURIComponent(id):""),id?"PATCH":"POST",{...input,version});
}
export async function deleteAbsenceReasonAction(id:string,version:number){
  return call<{id:string}>(absencePath+"/"+encodeURIComponent(id),"DELETE",{version});
}
export async function getAbsenceHistoryAction(id:string,query:import("./employment-reason-actions").EmploymentReasonHistoryQuery){
  const params=new URLSearchParams(Object.entries(query).filter(([,value])=>value!==undefined).map(([key,value])=>[key,String(value)]));
  return call<import("./employment-reason-actions").EmploymentReasonHistory>(absencePath+"/"+encodeURIComponent(id)+"/history?"+params,"GET");
}

const overtimeReasonPath = "/attendance-requests/overtime-reasons";
export async function getOvertimeReasonCatalogAction() {
  return call<OvertimeReasonCatalog>(overtimeReasonPath, "GET");
}
export async function updateOvertimeReasonAction(id: string, version: number, dto: ReasonDraft) {
  return call<{ id: string }>(`${overtimeReasonPath}/${encodeURIComponent(id)}`, "PATCH", { ...dto, version });
}
export async function deleteOvertimeReasonAction(id: string, version: number) {
  return call<{ id: string }>(`${overtimeReasonPath}/${encodeURIComponent(id)}`, "DELETE", { version });
}
export async function getOvertimeReasonHistoryAction(id: string, query: import("./employment-reason-actions").EmploymentReasonHistoryQuery) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
  return call<import("./employment-reason-actions").EmploymentReasonHistory>(`${overtimeReasonPath}/${encodeURIComponent(id)}/history?${params}`, "GET");
}

// LV-40: the other lists of Đơn từ → Cài đặt chung.
const catalogPath = (kind: RequestCatalogKind, id?: string) => `/attendance-requests/catalogs/${encodeURIComponent(kind)}${id ? `/${encodeURIComponent(id)}` : ""}`;
export async function getRequestCatalogAction(kind: RequestCatalogKind) {
  return call<{ items: RequestCatalogItem[] }>(catalogPath(kind), "GET");
}
export async function getRequestCatalogTargetsAction() {
  return call<RequestCatalogTargets>("/attendance-requests/catalogs/targets", "GET");
}
export async function createRequestCatalogAction(kind: RequestCatalogKind, items: RequestCatalogDraft[]) {
  return call<RequestCatalogItem[]>(catalogPath(kind), "POST", { items });
}
export async function updateRequestCatalogAction(kind: RequestCatalogKind, id: string, version: number, dto: RequestCatalogDraft) {
  return call<RequestCatalogItem>(catalogPath(kind, id), "PATCH", { ...dto, version });
}
export async function deleteRequestCatalogAction(kind: RequestCatalogKind, id: string, version: number) {
  return call<{ id: string }>(catalogPath(kind, id), "DELETE", { version });
}
export async function getRequestCatalogHistoryAction(kind: RequestCatalogKind, id: string, query: import("./employment-reason-actions").EmploymentReasonHistoryQuery) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
  return call<import("./employment-reason-actions").EmploymentReasonHistory>(`${catalogPath(kind, id)}/history?${params}`, "GET");
}

export async function getRequestLabelsAction() {
  return call<{ items: RequestLabel[]; canAssign: boolean }>("/requests/labels", "GET");
}
export async function setRequestLabelsAction(id: string, labelIds: string[]) {
  const result = await call<{ id: string }>(`/requests/${encodeURIComponent(id)}/labels`, "PUT", { labelIds });
  refresh();
  return result;
}

// LV-41: update only this policy, leaving concurrently edited request rules intact.
