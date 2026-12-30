"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import {
  payrollCyclePath, type AddPayrollMembers, type PayrollAttachment, type PayrollCycleApproval, type PayrollCycleHistory, type PayrollCycleItems, type PayrollImportRecord,
  type PayrollCycleConfiguration, type PayrollCycleConfigurationInput, type PayrollCyclePerson,
  type PayrollCycleScopeOptions, type PayrollCycleSummary, type PayrollMemberOption, type CycleCalculationInput, type CycleCalculationPreview
} from "@/lib/payroll-cycle";
import {
  payrollTemplatePath, type PayrollActivityEntry, type PayrollDataset, type PayrollDatasetSummary, type PayrollPreview, type PayrollPreviewInput, type PayrollTemplateOptions,
  type PayrollTemplateConfiguration, type PayrollTemplateDetail, type PayrollTemplateSummary
} from "@/lib/payroll-template";
import { getTwoFactorStatus, type TwoFactorStatus } from "@/lib/two-factor-actions";
import type { PayrollExportHistory, PayrollExportKind } from "@/lib/payroll-list-kinds";
import { payrollProductsPath, payrollSettingsPath, type PayrollGeneralOptions, type PayrollGeneralSettings, type PayrollIntegrationStatus, type PayrollLockRule, type PayrollLockRulesScreen, type PayrollProduct, type PayrollProductInput, type PayrollProductsScreen, type PayrollProductType, type PayrollSecondaryAssignmentInput, type PayrollSecondaryScreen, type Payslip, type PayslipDetail, type PayslipFeedback } from "@/lib/payroll-settings";

import { payrollConsolidationsPath, type ConsolidationDetail, type ConsolidationInput, type ConsolidationScreen, type PieceworkInput, type PieceworkScreen } from "@/lib/payroll-reporting";
import { payrollReportsPath, type PayrollReport, type PayrollReportCatalog } from "@/lib/payroll-reports";
import type { PayrollTaxReport } from "@/lib/payroll-tax";

type PayrollResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status?: number; code?: string; verification?: TwoFactorStatus };

const templateIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const invalidTemplate = { ok: false, status: 404, error: "Không tìm thấy mẫu bảng lương." } as const;

async function requestPayrollTemplate<T>(
  path: string, method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", input?: unknown,
  resource: "payroll-templates" | "payroll-cycles" | "payroll-items" | "payroll-settings" | "payroll-products" | "payroll-exports" | "payslips" | "payslips/me" | "payroll-consolidations" | "payroll-tax" | "payroll-reports" | "user-preferences" = "payroll-templates"
): Promise<PayrollResult<T>> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };

  const fallback = resource === "payroll-settings"
    ? "Không thực hiện được thao tác trên cài đặt bảng lương. Vui lòng thử lại sau."
    : resource === "payslips/me" || resource === "payslips" ? "Không thực hiện được thao tác trên phiếu lương. Vui lòng thử lại sau."
    : resource !== "payroll-templates"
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
    return { ok: false, status: response.status, code: body?.code, error: [400, 404, 409].includes(response.status) && message ? message : fallback };
  } catch {
    return { ok: false, error: fallback };
  }
}

export async function getPayrollGeneralSettings() {
  return requestPayrollTemplate<PayrollGeneralSettings>("", "GET", undefined, "payroll-settings");
}

export async function updatePayrollGeneralSettings(input: Omit<PayrollGeneralOptions, "templateCode" | "productCode"> & {
  templateCode: Omit<PayrollGeneralOptions["templateCode"], "next"> & { next?: number };
  productCode: Omit<PayrollGeneralOptions["productCode"], "next"> & { next?: number };
}) {
  const result = await requestPayrollTemplate<PayrollGeneralOptions>("", "PATCH", input, "payroll-settings");
  if (result.ok) revalidatePath(payrollSettingsPath);
  return result;
}

export async function getPayrollTemplateDatasets(id: string): Promise<PayrollResult<PayrollDataset[]>> {
  if (!templateIdPattern.test(id)) return invalidTemplate;
  return requestPayrollTemplate<PayrollDataset[]>(`/${id}/datasets`, "GET");
}

export async function getPayrollCycleDatasets(id: string) {
  return requestPayrollTemplate<PayrollDatasetSummary[]>(`/${encodeURIComponent(id)}/datasets`, "GET", undefined, "payroll-cycles");
}

export async function getPayrollTemplateCodePolicy() {
  return requestPayrollTemplate<{ allowManual: boolean; pattern: string; suggestion: string | null }>("/code-policy", "GET");
}

export async function getPayrollTemplateOptions(search = "") {
  return requestPayrollTemplate<PayrollTemplateOptions>(`/options?${new URLSearchParams({ search: search.slice(0, 120) })}`, "GET");
}

export async function getPayrollLockRules() {
  return requestPayrollTemplate<PayrollLockRulesScreen>("/lock-rules", "GET", undefined, "payroll-settings");
}

export async function savePayrollLockRule(rule: Omit<PayrollLockRule, "id">, id?: string) {
  if (id && !templateIdPattern.test(id)) return { ok: false, error: "Không tìm thấy cảnh báo." } as const;
  const result = await requestPayrollTemplate<{ id: string }>(`/lock-rules${id ? `/${id}` : ""}`, id ? "PATCH" : "POST", rule, "payroll-settings");
  if (result.ok) revalidatePath(payrollSettingsPath);
  return result;
}

export async function deletePayrollLockRule(id: string) {
  if (!templateIdPattern.test(id)) return { ok: false, error: "Không tìm thấy cảnh báo." } as const;
  const result = await requestPayrollTemplate<{ id: string }>(`/lock-rules/${id}`, "DELETE", undefined, "payroll-settings");
  if (result.ok) revalidatePath(payrollSettingsPath);
  return result;
}

export async function getPayrollProductTypes() {
  return requestPayrollTemplate<PayrollProductType[]>("/product-types", "GET", undefined, "payroll-settings");
}

export async function createPayrollProductTypes(names: string[]) {
  const result = await requestPayrollTemplate<PayrollProductType[]>("/product-types", "POST", { names }, "payroll-settings");
  if (result.ok) revalidatePath(payrollSettingsPath);
  return result;
}

export async function listPayrollProducts() {
  return requestPayrollTemplate<PayrollProductsScreen>("", "GET", undefined, "payroll-products");
}

export async function savePayrollProduct(input: PayrollProductInput, id?: string) {
  const result = await requestPayrollTemplate<PayrollProduct>(id ? `/${encodeURIComponent(id)}` : "", id ? "PATCH" : "POST", input, "payroll-products");
  if (result.ok) revalidatePath(payrollProductsPath);
  return result;
}

const recordKinds = {
  templates: { path: payrollTemplatePath, resource: "payroll-templates", idKey: "templateIds" },
  products: { path: payrollProductsPath, resource: "payroll-products", idKey: "productIds" }
} as const;

export async function changePayrollRecords(kind: keyof typeof recordKinds, ids: string[], change: { active: boolean } | "delete", refresh = true) {
  const { path, resource, idKey } = recordKinds[kind];
  const result = change === "delete"
    ? await requestPayrollTemplate<{ count: number }>("/delete", "POST", { [idKey]: ids }, resource)
    : await requestPayrollTemplate<{ count: number }>("/status", "POST", { [idKey]: ids, active: change.active }, resource);
  if (result.ok && refresh) revalidatePath(path);
  return result;
}

// Each account arranges its own menus and detail pages; without a saved choice the pages use Trial's defaults.
export async function getPayrollRecordPreferences(kind: keyof typeof recordKinds) {
  const read = async (name: string) => {
    const result = await requestPayrollTemplate<{ value: unknown }>(`/payroll.${kind}.${name}`, "GET", undefined, "user-preferences");
    return result.ok ? result.data.value : null;
  };
  const [rowActions, actions, layout] = await Promise.all([read("row-actions"), read("detail-actions"), read("detail-layout")]);
  return { rowActions, actions, layout };
}

export async function getPayrollProductHistory(id: string) {
  return requestPayrollTemplate<PayrollActivityEntry[]>(`/${encodeURIComponent(id)}/history`, "GET", undefined, "payroll-products");
}

export async function getPayrollExportHistory(kind: PayrollExportKind, page: number) {
  return requestPayrollTemplate<PayrollExportHistory>(`?${new URLSearchParams({ kind, page: String(page) })}`, "GET", undefined, "payroll-exports");
}

export async function getPayrollIntegrationStatus() {
  return requestPayrollTemplate<PayrollIntegrationStatus>("/api-key", "GET", undefined, "payroll-settings");
}

export async function rotatePayrollIntegrationKey() {
  const result = await requestPayrollTemplate<PayrollIntegrationStatus & { token: string }>("/api-key", "POST", undefined, "payroll-settings");
  if (result.ok) revalidatePath(payrollSettingsPath);
  return result;
}

export async function revokePayrollIntegrationKey() {
  const result = await requestPayrollTemplate<PayrollIntegrationStatus>("/api-key", "DELETE", undefined, "payroll-settings");
  if (result.ok) revalidatePath(payrollSettingsPath);
  return result;
}

export async function getPayrollSecondaryAssignments() {
  return requestPayrollTemplate<PayrollSecondaryScreen>("/secondary-assignments", "GET", undefined, "payroll-settings");
}

export async function changePayrollSecondaryAssignment(input: PayrollSecondaryAssignmentInput | string) {
  const result = typeof input === "string"
    ? await requestPayrollTemplate<{ id: string }>(`/secondary-assignments/${encodeURIComponent(input)}`, "DELETE", undefined, "payroll-settings")
    : await requestPayrollTemplate<{ id: string }>("/secondary-assignments", "POST", input, "payroll-settings");
  if (result.ok) revalidatePath(payrollSettingsPath);
  return result;
}

export async function listMyPayslips() {
  return requestPayrollTemplate<Payslip[]>("", "GET", undefined, "payslips/me");
}

export async function getMyPayslip(cycleId: string) {
  if (!templateIdPattern.test(cycleId)) return { ok: false, status: 404, error: "Không tìm thấy phiếu lương." } as const;
  return requestPayrollTemplate<PayslipDetail>(`/${encodeURIComponent(cycleId)}`, "GET", undefined, "payslips/me");
}

export async function getPayslipFeedback(id: string, own: boolean) {
  return requestPayrollTemplate<PayslipFeedback>(`/${encodeURIComponent(id)}/feedback`, "GET", undefined, own ? "payslips/me" : "payslips");
}

export async function sendPayslipFeedback(id: string, own: boolean, message: string) {
  return requestPayrollTemplate<PayslipFeedback>(`/${encodeURIComponent(id)}/feedback`, "POST", { message }, own ? "payslips/me" : "payslips");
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

export async function savePayrollTemplateAction(configuration: PayrollTemplateConfiguration, target: { id: string; expectedVersion: number; active: boolean } | { code?: string }): Promise<PayrollResult<PayrollTemplateSummary>> {
  if ("id" in target && !templateIdPattern.test(target.id)) return invalidTemplate;
  const result = "id" in target
    ? await requestPayrollTemplate<PayrollTemplateSummary>(`/${encodeURIComponent(target.id)}`, "PATCH", { ...configuration, expectedVersion: target.expectedVersion, active: target.active })
    : await requestPayrollTemplate<PayrollTemplateSummary>("", "POST", { ...configuration, code: target.code });
  if (result.ok) revalidatePath(payrollTemplatePath);
  return result;
}

export async function listPayrollCycleSummaries() {
  return requestPayrollTemplate<PayrollCycleSummary[]>("/summary", "GET", undefined, "payroll-cycles");
}

export async function getPayrollCycleApproval(id: string) {
  return requestPayrollTemplate<PayrollCycleApproval>(`/${encodeURIComponent(id)}/approval`, "GET", undefined, "payroll-cycles");
}

export async function changePayrollCycleApproval(id: string, operation: "submit" | "publish" | "send-payslips") {
  const action = operation;
  const result = await requestPayrollTemplate<{ id: string; status: string }>(`/${encodeURIComponent(id)}/${action}`, "POST", undefined, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function getPayrollCycleScopeOptions() {
  return requestPayrollTemplate<PayrollCycleScopeOptions>("/scope-options", "GET", undefined, "payroll-cycles");
}

export async function getPayrollCycleItems(id: string) {
  return requestPayrollTemplate<PayrollCycleItems>(`/${encodeURIComponent(id)}/items`, "GET", undefined, "payroll-cycles");
}

export async function previewCycleCalculation(id: string, input: CycleCalculationInput) {
  return requestPayrollTemplate<CycleCalculationPreview>(`/${encodeURIComponent(id)}/calculate`, "POST", { ...input, save: false }, "payroll-cycles");
}

export async function saveCycleCalculation(id: string, input: CycleCalculationInput, revision: string | null) {
  const result = await requestPayrollTemplate<{ id: string }>(`/${encodeURIComponent(id)}/calculate`, "POST",
    { ...input, save: true, expectedRevision: revision ?? undefined }, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function recalculatePayrollRow(id: string, employeeId: string, expectedRevision: string) {
  const result = await requestPayrollTemplate<{ id: string }>(`/${encodeURIComponent(id)}/recalculate`, "POST",
    { employeeId, expectedRevision }, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function recalculatePayrollCycle(id: string) {
  const result = await requestPayrollTemplate<{ id: string; status: string; total: number }>(
    `/${encodeURIComponent(id)}/recalculate-all`, "POST", undefined, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function deletePayrollCycle(id: string) {
  const result = await requestPayrollTemplate<{ id: string }>(
    `/${encodeURIComponent(id)}`, "DELETE", undefined, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function getPayrollCycleHistory(id: string, kind: "activity" | "members", before?: string) {
  const path = kind === "members" ? "member-history" : "history";
  return requestPayrollTemplate<PayrollCycleHistory>(
    `/${encodeURIComponent(id)}/${path}${before ? `?before=${encodeURIComponent(before)}` : ""}`, "GET", undefined, "payroll-cycles");
}

export async function getPayrollCycleConfiguration(id: string) {
  return requestPayrollTemplate<PayrollCycleConfiguration>(`/${encodeURIComponent(id)}/configuration`, "GET", undefined, "payroll-cycles");
}

export async function findPayrollCycleConfigurationPeople(id: string, query: string) {
  return requestPayrollTemplate<PayrollCyclePerson[]>(
    `/${encodeURIComponent(id)}/configuration/people?q=${encodeURIComponent(query)}`, "GET", undefined, "payroll-cycles");
}

export async function updatePayrollCycleConfiguration(id: string, input: PayrollCycleConfigurationInput) {
  const result = await requestPayrollTemplate<{ id: string }>(`/${encodeURIComponent(id)}/configuration`, "PATCH", input, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function getPayrollCycleAttachments(id: string) {
  return requestPayrollTemplate<PayrollAttachment[]>(`/${encodeURIComponent(id)}/attachments`, "GET", undefined, "payroll-cycles");
}

export async function getPayrollImportHistory() {
  return requestPayrollTemplate<PayrollImportRecord[]>("/import/history", "GET", undefined, "payroll-cycles");
}

export async function findPayrollMemberOptions(id: string, query: string) {
  return requestPayrollTemplate<PayrollMemberOption[]>(`/${encodeURIComponent(id)}/member-options?q=${encodeURIComponent(query)}`, "GET", undefined, "payroll-cycles");
}

export async function addPayrollMembersAction(id: string, input: AddPayrollMembers) {
  const result = await requestPayrollTemplate<{ id: string; added: number }>(`/${encodeURIComponent(id)}/members`, "POST", input, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function createPayrollCycleAction(input: {
  templateId: string; templateVersion: number; month: string; departmentIds?: string[]; positionIds?: string[];
  source?: "manual" | "attendance";
}) {
  const result = await requestPayrollTemplate<PayrollCycleSummary>("", "POST", input, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function mutatePayrollCycleAction(id: string, command:
  { name: string } | { lock: boolean; reason?: string } | { net: string; employeeId?: string } | { employeeIds: string[] }
) {
  const path = `/${encodeURIComponent(id)}`;
  const result = "employeeIds" in command
    ? await requestPayrollTemplate<{ id: string; removed: number }>(`${path}/members/remove`, "POST", command, "payroll-cycles")
    : "net" in command
    ? command.employeeId
      ? await requestPayrollTemplate<{ id: string }>(`${path}/members/${encodeURIComponent(command.employeeId)}/result`, "POST", { net: command.net }, "payroll-cycles")
      : await requestPayrollTemplate<{ id: string }>(path, "PATCH", command, "payroll-items")
    : "name" in command
      ? await requestPayrollTemplate<{ id: string }>(path, "PATCH", command, "payroll-cycles")
      : await requestPayrollTemplate<{ id: string }>(`${path}/${command.lock ? "lock" : "unlock"}`, "POST",
        command.lock && command.reason ? { reason: command.reason } : undefined, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function getPayrollPiecework(id: string) {
  return requestPayrollTemplate<PieceworkScreen>(`/${encodeURIComponent(id)}/piecework`, "GET", undefined, "payroll-cycles");
}

export async function savePayrollPiecework(id: string, input: PieceworkInput) {
  const result = await requestPayrollTemplate<{ id: string }>(`/${encodeURIComponent(id)}/piecework`, "POST", input, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function removePayrollPiecework(id: string, entry: string) {
  const result = await requestPayrollTemplate<{ id: string }>(`/${encodeURIComponent(id)}/piecework/${encodeURIComponent(entry)}`, "DELETE", undefined, "payroll-cycles");
  if (result.ok) revalidatePath(payrollCyclePath);
  return result;
}

export async function getPayrollTax(query: string) {
  return requestPayrollTemplate<PayrollTaxReport>(query ? `?${query}` : "", "GET", undefined, "payroll-tax");
}

export async function listPayrollReports() {
  return requestPayrollTemplate<PayrollReportCatalog>("", "GET", undefined, "payroll-reports");
}

export async function getPayrollReport(key: string, query: string) {
  return requestPayrollTemplate<PayrollReport>(`/${encodeURIComponent(key)}${query && `?${query}`}`, "GET", undefined, "payroll-reports");
}

export async function savePayrollReportViewers(key: string, employeeIds: string[]) {
  const result = await requestPayrollTemplate<{ count: number }>(`/${encodeURIComponent(key)}/viewers`, "PUT", { employeeIds }, "payroll-reports");
  if (result.ok) revalidatePath(payrollReportsPath);
  return result;
}

export async function listPayrollConsolidations() {
  return requestPayrollTemplate<ConsolidationScreen>("", "GET", undefined, "payroll-consolidations");
}

export async function getPayrollConsolidation(id: string) {
  return requestPayrollTemplate<ConsolidationDetail>(`/${encodeURIComponent(id)}`, "GET", undefined, "payroll-consolidations");
}

export async function createPayrollConsolidation(input: ConsolidationInput) {
  const result = await requestPayrollTemplate<{ id: string }>("", "POST", input, "payroll-consolidations");
  if (result.ok) revalidatePath(payrollConsolidationsPath);
  return result;
}

export async function getPayrollCalculationRun(id: string) {
  const response = await requestPayrollTemplate<{ run: {
    id: string; status: string; total: number; completed: number; progress: number;
    errors: { employee: string; message: string }[];
  } | null }>(`/${encodeURIComponent(id)}/calculation-run`, "GET", undefined, "payroll-cycles");
  return response.ok ? { ok: true as const, data: response.data.run } : response;
}
