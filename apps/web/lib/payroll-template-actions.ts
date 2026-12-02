"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { payrollCyclePath, type PayrollCycleSummary } from "@/lib/payroll-cycle";
import {
  payrollTemplatePath, type PayrollPreview, type PayrollPreviewInput,
  type PayrollTemplateConfiguration, type PayrollTemplateDetail, type PayrollTemplateSummary
} from "@/lib/payroll-template";
import { getTwoFactorStatus, type TwoFactorStatus } from "@/lib/two-factor-actions";

type PayrollResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status?: number; verification?: TwoFactorStatus };

const templateIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const invalidTemplate = { ok: false, status: 404, error: "Không tìm thấy mẫu bảng lương." } as const;

async function requestPayrollTemplate<T>(
  path: string, method: "GET" | "POST" | "PATCH" | "DELETE", input?: unknown,
  resource: "payroll-templates" | "payroll-cycles" = "payroll-templates"
): Promise<PayrollResult<T>> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };

  const fallback = resource === "payroll-cycles"
    ? "Không thực hiện được thao tác trên kỳ lương. Vui lòng thử lại sau."
    : "Không thực hiện được thao tác trên mẫu bảng lương. Vui lòng thử lại sau.";
  try {
    const response = await fetch(`${getApiBaseUrl()}/${resource}${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(input === undefined ? {} : { "Content-Type": "application/json" }) },
      body: input === undefined ? undefined : JSON.stringify(input),
      cache: "no-store"
    });
    if (response.ok) return { ok: true, data: (await response.json()) as T };

    const body = (await response.json().catch(() => null)) as { code?: string; message?: string | string[] } | null;
    if (body?.code === "two_factor_step_up_required") {
      const status = await getTwoFactorStatus();
      return status.ok
        ? { ok: false, error: "Xác thực bảo mật 2 lớp để truy cập bảng lương.", verification: status.data }
        : { ok: false, error: status.error };
    }
    if (response.status === 403) return { ok: false, error: "Tài khoản hiện tại không có quyền thực hiện thao tác này." };
    if (response.status === 401) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
    const message = Array.isArray(body?.message) ? body.message.join(". ") : body?.message;
    return { ok: false, status: response.status, error: [400, 404, 409].includes(response.status) && message ? message : fallback };
  } catch {
    return { ok: false, error: fallback };
  }
}

export async function previewPayrollAction(input: PayrollPreviewInput) {
  return requestPayrollTemplate<PayrollPreview>("/preview", "POST", input);
}

export async function listPayrollTemplates() {
  return requestPayrollTemplate<PayrollTemplateSummary[]>("", "GET");
}

export async function getPayrollTemplate(id: string, version?: number): Promise<PayrollResult<PayrollTemplateDetail>> {
  if (!templateIdPattern.test(id)) return invalidTemplate;
  return requestPayrollTemplate<PayrollTemplateDetail>(`/${encodeURIComponent(id)}${version ? `?version=${encodeURIComponent(version)}` : ""}`, "GET");
}

export async function savePayrollTemplateAction(configuration: PayrollTemplateConfiguration, target: { id: string; expectedVersion: number } | { code: string }): Promise<PayrollResult<PayrollTemplateSummary>> {
  if ("id" in target && !templateIdPattern.test(target.id)) return invalidTemplate;
  const result = "id" in target
    ? await requestPayrollTemplate<PayrollTemplateSummary>(`/${encodeURIComponent(target.id)}`, "PATCH", { ...configuration, expectedVersion: target.expectedVersion })
    : await requestPayrollTemplate<PayrollTemplateSummary>("", "POST", { ...configuration, code: target.code });
  if (result.ok) revalidatePath(payrollTemplatePath);
  return result;
}

export async function archivePayrollTemplateAction(id: string, expectedVersion: number): Promise<PayrollResult<PayrollTemplateSummary>> {
  if (!templateIdPattern.test(id)) return invalidTemplate;
  const result = await requestPayrollTemplate<PayrollTemplateSummary>(`/${encodeURIComponent(id)}?version=${encodeURIComponent(expectedVersion)}`, "DELETE");
  if (result.ok) revalidatePath(payrollTemplatePath);
  return result;
}

export async function listPayrollCycleSummaries() {
  return requestPayrollTemplate<PayrollCycleSummary[]>("/summary", "GET", undefined, "payroll-cycles");
}

export async function createPayrollCycleAction(input: { templateId: string; templateVersion: number; month: string }) {
  const result = await requestPayrollTemplate<PayrollCycleSummary>("", "POST", input, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}
