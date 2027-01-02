"use server";

import { sendDiscussion } from "@/lib/discussion-api";
import { revalidatePath } from "next/cache";
import { getAppendixActivity, getPersonnelContractDetailData } from "@/lib/personnel-contract-directory-api";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { TerminationReason } from "@/lib/contracts";
import type { SalaryGroupInput } from "@/lib/salary-profiles";
import type { PositionGrades } from "@/lib/personnel-grades";

// Phase 4 task 5: contract changes (CT-03 → CT-08, CT-12). Ids are checked so an action cannot be
// pointed at another route.

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const ID = /^[\w-]+$/;

export type ContractTermsInput = { departmentId?: string; positionId?: string; jobTitleId?: string; workplaceId?: string; workMode?: string; workingHours?: string };
export type ContractInput = ContractTermsInput & {
  jobLevelId?: string;
  authorizationNumber?: string;
  currencyCode?: string;
  exchangeRate?: string;
  employeeId?: string;
  contractTypeId: string;
  code?: string;
  startDate: string;
  endDate?: string;
  signedDate?: string;
  signerId?: string;
  note?: string;
  salaryProfiles?: SalaryGroupInput[];
};

async function send<T>(path: string, method: "GET" | "POST" | "PATCH" | "DELETE", body?: unknown | FormData): Promise<Result<{ data: T }>> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
  try {
    const isForm = body instanceof FormData;
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}) },
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      cache: "no-store"
    });
    const payload = (await response.json().catch(() => null)) as ({ message?: string | string[] } & T) | null;
    if (response.ok) return { ok: true, data: payload as T };
    const message = (Array.isArray(payload?.message) ? payload.message : payload?.message ? [payload.message] : []).map((item) => item.replace(/^(?:[A-Za-z]+\.(?:\d+\.)?)+/, "")).join(". ");
    if (response.status === 403) return { ok: false, error: message || "Tài khoản hiện tại không có quyền với hợp đồng này." };
    if (response.status === 413) return { ok: false, error: "Tệp quá lớn (tối đa 10 MB)." };
    const unavailable = method === "GET" ? "Không tải được ngạch bậc lương." : "Không lưu được. Vui lòng thử lại sau.";
    return { ok: false, error: response.status >= 500 || !message ? unavailable : message };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại sau." };
  }
}

function refresh(contractId?: string) {
  revalidatePath("/apps/personnel-contract-contract");
  if (contractId) revalidatePath("/apps/personnel-contract-contract/view");
  revalidatePath("/user");
}

const clean = <T extends Record<string, unknown>>(input: T) => Object.fromEntries(Object.entries(input).filter(([, value]) => value !== "" && value !== undefined && value !== null)) as T;

export async function getContractGradesAction(employeeId: string) {
  if (!ID.test(employeeId)) return { ok: false as const, error: "Chọn nhân sự." };
  return send<{ positionId: string | null; catalog: PositionGrades | null }>(`/contracts/employee/${employeeId}/salary-grades`, "GET");
}

export async function previewContractCodeAction(employeeId: string, contractTypeId: string, startDate: string) {
  const query = new URLSearchParams();
  if (employeeId && ID.test(employeeId)) query.set("employeeId", employeeId);
  if (contractTypeId && ID.test(contractTypeId)) query.set("contractTypeId", contractTypeId);
  if (/^\d{4}-\d{2}-\d{2}$/.test(startDate)) query.set("startDate", startDate);
  const result = await send<{ code: string; pattern: string }>("/contract-settings/preview?" + query, "GET");
  return result.ok ? result.data : null;
}

type ContractSaved = { id: string; requestId?: string };

export async function createContractAction(input: ContractInput): Promise<Result<ContractSaved>> {
  if (!input.employeeId || !ID.test(input.employeeId)) return { ok: false, error: "Chọn nhân sự." };
  const result = await send<ContractSaved>("/contracts", "POST", clean(input));
  if (!result.ok) return result;
  refresh(result.data.id);
  return { ok: true, id: result.data.id, requestId: result.data.requestId };
}

export async function renewContractAction(contractId: string, input: ContractInput): Promise<Result<ContractSaved>> {
  if (!ID.test(contractId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { employeeId, ...rest } = input;
  const result = await send<ContractSaved>(`/contracts/${contractId}/renew`, "POST", clean(rest));
  if (!result.ok) return result;
  refresh(contractId);
  return { ok: true, id: result.data.id, requestId: result.data.requestId };
}

export async function updateContractAction(contractId: string, input: Partial<ContractInput>): Promise<Result<ContractSaved>> {
  if (!ID.test(contractId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { employeeId, ...rest } = input;
  // Clearing an optional field is different from omitting it on PATCH.
  const payload = Object.fromEntries(Object.entries(rest).filter(([k,v]) =>
    v !== "" || (k !== "code" && k !== "contractTypeId")).map(([k,v]) => [k,v === "" ? null : v]));
  const result = await send<{ requestId?: string }>(`/contracts/${contractId}`, "PATCH", payload);
  if (!result.ok) return result;
  refresh(contractId);
  return { ok: true, id: contractId, requestId: result.data?.requestId };
}

export async function terminateContractAction(contractId: string, input: { terminatedAt: string; reason: TerminationReason; note?: string }): Promise<Result> {
  if (!ID.test(contractId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const result = await send(`/contracts/${contractId}/terminate`, "POST", clean(input));
  if (!result.ok) return result;
  refresh(contractId);
  return { ok: true };
}

export async function addAppendixAction(
  contractId: string,
  input: { code?: string; effectiveFrom: string; effectiveTo?: string; signedDate?: string; note?: string; noteHtml?:string; changes?: ContractTermsInput & {jobLevelId?:string; signerId?:string}; salary?: SalaryGroupInput; salaryProfiles?: SalaryGroupInput[] }
): Promise<Result> {
  if (!ID.test(contractId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const changes = input.changes ? clean(input.changes) : undefined;
  const result = await send(`/contracts/${contractId}/appendices`, "POST", clean({ ...input, changes: changes && Object.keys(changes).length ? changes : undefined }));
  if (!result.ok) return result;
  refresh(contractId);
  return { ok: true };
}

export async function editAppendixAction(contractId: string, appendixId: string,
  input: Omit<Parameters<typeof addAppendixAction>[1], "salary" | "salaryProfiles">): Promise<Result> {
  if (!ID.test(contractId) || !ID.test(appendixId)) return {ok:false,error:"Yêu cầu không hợp lệ."};
  const result = await send(`/contract-appendices/${appendixId}`, "PATCH", {
    ...input, effectiveTo: input.effectiveTo || null, signedDate: input.signedDate || null,
    changes: clean(input.changes ?? {})
  });
  if (!result.ok) return result;
  refresh(contractId);
  revalidatePath("/apps/personnel-contract-appendix/view");
  return {ok:true};
}

export async function deleteAppendixAction(appendixId: string): Promise<Result> {
  if (!ID.test(appendixId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const result = await send(`/contract-appendices/${appendixId}`, "DELETE");
  if (!result.ok) return result;
  refresh("x");
  return { ok: true };
}

export async function uploadContractScanAction(contractId: string, formData: FormData, appendix = false): Promise<Result> {
  if (!ID.test(contractId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Chọn tệp cần tải lên." };
  if (file.size > 10 * 1024 * 1024) return { ok: false, error: "Tệp quá lớn (tối đa 10 MB)." };
  const body = new FormData();
  body.append("file", file, file.name);
  const result = await send(`/${appendix ? "contract-appendices" : "contracts"}/${contractId}/files`, "POST", body);
  if (!result.ok) return result;
  if (appendix) revalidatePath("/apps/personnel-contract-appendix/view");
  refresh(contractId);
  return { ok: true };
}

export async function deleteContractScanAction(fileId: string): Promise<Result> {
  if (!ID.test(fileId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const result = await send(`/files/${fileId}`, "DELETE");
  if (!result.ok) return result;
  refresh("x");
  return { ok: true };
}

export async function createContractTypesAction(rows: { name: string; durationMonths?: number; isProbation: boolean }[]): Promise<Result> {
  const valid = rows.filter((row) => row.name.trim().length >= 2);
  if (!valid.length) return { ok: false, error: "Hãy nhập ít nhất một tên loại hợp đồng (từ 2 ký tự)." };
  for (const row of valid) {
    const result = await send("/contract-types", "POST", clean({ ...row, name: row.name.trim() }));
    if (!result.ok) return result;
  }
  revalidatePath("/admin/settings/contract-types");
  return { ok: true };
}

export async function deleteContractTypesAction(ids: string[]): Promise<Result> {
  for (const id of [...new Set(ids)].filter((item) => ID.test(item))) {
    const result = await send(`/contract-types/${id}`, "DELETE");
    if (!result.ok) return result;
  }
  revalidatePath("/admin/settings/contract-types");
  return { ok: true };
}

export async function commentOnContract(id: string, body: string, appendix = false, html?: string, uploads?: FormData, parentId?: string) {
  const result = await sendDiscussion(appendix ? "contract-appendices" : "contracts", id, body, html, uploads,
    parentId === undefined ? undefined : { type: "reply", parentId });
  if (!result.ok) return result;
  // The preview can be nested in a directory or warning page. Only return its
  // authorized discussion and history, never the rest of the contract.
  const activity = await readContractDiscussion(id, appendix);
  return { ...result, activity };
}

export async function readContractDiscussion(id: string, appendix: boolean) {
  if (typeof id !== "string" || !ID.test(id) || typeof appendix !== "boolean") return null;
  try {
    const data = appendix ? await getAppendixActivity(id) : (await getPersonnelContractDetailData(id)).contract;
    if (data) return { comments: data.comments ?? [], history: data.history ?? [] };
  } catch {
    // A failed read must not trigger a second submission of the saved comment.
  }
  return null;
}

export async function deleteContractAction(id: string, updatedAt: string): Promise<Result> {
  if (!ID.test(id) || !Number.isFinite(Date.parse(updatedAt))) return {ok: false, error:"Vui lòng tải lại hợp đồng."};
  const result = await send<{id:string}>(`/contracts/${id}`, "DELETE", {updatedAt});
  if (!result.ok) return result;
  refresh(id);
  return {ok:true};
}

export type EditorStamp = { id: string; version: string };
export type EditorReply = { draft: EditorStamp | null; content?: string; stale?: boolean };
export async function loadContractDraft(slot: string) {
  return send<EditorReply>("/contracts/form/draft?slot=" + encodeURIComponent(slot), "GET");
}
export async function saveContractDraft(input: {slot:string;employeeId:string;sourceVersion?:string;version?:string;content:string}) {
  return send<EditorStamp>("/contracts/form/draft", "POST", input);
}
export async function discardContractDraft(stamp: EditorStamp) {
  if (!ID.test(stamp.id)) return {ok:false as const,error:"Bản nháp không hợp lệ."};
  return send("/contracts/form/draft/"+stamp.id,"DELETE",{updatedAt:stamp.version});
}
export type SalaryCells = Record<string,Record<string,number>>;
export async function getContractCells(ids:string[]) {
  return send<SalaryCells>("/contracts/directory/salaries","POST",{ids});
}
export type ContractMetrics = Record<string,number|Record<string,number>>;
export async function getContractMetrics(widgets: (import("./contract-preferences").MetricQuery & {id:string})[]) {
  return send<ContractMetrics>("/contracts/directory/statistics","POST",{widgets});
}
export type InsuranceData = {
  employees: {id:string;code:string;fullName:string}[];
  movements: {id:string;kind:string;effectiveDate:string;employee:{code:string;fullName:string}}[];
};
export async function getInsuranceData(q:string, employeeId?:string) {
  if (employeeId) return send<InsuranceData>("/contracts/directory/insurance?employeeId="+encodeURIComponent(employeeId),"GET");
  return send<InsuranceData>("/contracts/directory/insurance?q="+encodeURIComponent(q),"GET");
}
export async function saveMovement(entry:string|{employeeId:string;kind:string;effectiveDate:string}) {
  if(typeof entry!=="string") return send("/contracts/directory/insurance","POST",entry);
  if(!ID.test(entry))return {ok:false as const,error:"Biến động không hợp lệ."};
  return send("/contracts/directory/insurance/"+entry,"DELETE");
}

export async function getAppendixReasonsAction(id: string) {
  if (!ID.test(id)) return { ok: false as const, error: "Yêu cầu không hợp lệ." };
  return send<{ id: string; name: string }[]>(`/contract-appendices/${id}/reasons`, "GET");
}

export async function terminateAppendixAction(
  contractId: string,
  id: string,
  input: { terminatedAt: string; reason: TerminationReason; resignationId?: string }
): Promise<Result> {
  if (!ID.test(id) || !ID.test(contractId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const result = await send(`/contract-appendices/${id}/terminate`, "POST", input);
  if (!result.ok) return result;
  refresh(contractId);
  revalidatePath("/apps/personnel-contract-appendix/view");
  return { ok: true };
}

export async function changeContractScanAction(contractId: string, fileId: string, value: string | FormData): Promise<Result> {
  if (!ID.test(contractId) || !ID.test(fileId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const path = "/contracts/" + contractId + "/files/" + fileId;
  const result = typeof value === "string" ? await send(path, "PATCH", { name: value }) : await send(path, "POST", value);
  if (!result.ok) return result;
  refresh(contractId);
  return { ok: true };
}
