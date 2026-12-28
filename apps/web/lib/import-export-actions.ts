"use server";

import { MAX_IMPORT_BYTES } from "./import-size";
import { readContractWorkbook } from "@/lib/contract-workbook";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { getCurrentSessionUser } from "@/lib/auth-user";

// Server side of the shared import dialog and export button (API: /imports, /exports, see
// docs/design/import-export.md). These actions handle metadata and polling. Only signed storage
// URLs receive file bytes. The API token stays on the server.

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";


export type ImportIssue = { row: number; column?: string; message: string };

// AT-40 mapping imports: the fields the user may map, and what they chose.
export type MappingField = { key: string; label: string; required: boolean };
export type ImportOptions = { fromRow: number; toRow: number | null; mapping: Array<{ field: string; column: string }> };

export type ImportJobView = {
  id: string;
  type: string;
  status: "validating" | "validated" | "invalid" | "committing" | "committed" | "failed";
  totalRows: number;
  validRows: number;
  invalidRows: number;
  errorCount: number;
  errors: ImportIssue[];
  preview: Array<{ row: number; data: Record<string, unknown> }>;
  // Rows staged in the whole report and the 50-row page served (page given).
  previewTotal?: number;
  previewPage?: number | null;
  result: Record<string, number> | null;
  error: string | null;
};

export type ExportJobView = {
  id: string;
  status: "running" | "ready" | "failed";
  rowCount: number | null;
  fileName: string | null;
  downloadUrl: string | null;
  error: string | null;
};

export type TransferResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function authHeaders(json = true) {
  const token = await getSessionAccessToken();
  const headers = new Headers(json ? { "Content-Type": "application/json" } : {});
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return headers;
}

function friendlyError(status: number, fallback: string) {
  if (status === 401) return "Phiên đăng nhập đã hết hạn, hãy đăng nhập lại.";
  if (status === 403) return "Tài khoản hiện tại không có quyền thực hiện thao tác này.";
  if (status === 409) return "Dữ liệu đã thay đổi trạng thái, hãy tải lại và thử lại.";
  if (status === 503) return "Hệ thống xử lý nền đang bận hoặc chưa chạy, hãy thử lại sau.";
  return fallback;
}

async function call<T>(method: "GET" | "POST", path: string, body: unknown, fallback: string): Promise<TransferResult<T>> {
  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: await authHeaders(),
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store"
    });
    if (!response.ok) return { ok: false, error: friendlyError(response.status, fallback) };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, error: "Chưa kết nối được API, hãy thử lại." };
  }
}

export async function downloadImportTemplateAction(type: string): Promise<TransferResult<{ fileName: string; base64: string }>> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/imports/templates/${encodeURIComponent(type)}`, { headers: await authHeaders(false), cache: "no-store" });
    if (!response.ok) return { ok: false, error: friendlyError(response.status, "Không tải được file mẫu.") };
    const fileName = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? `mau-import-${type}.xlsx`;
    return { ok: true, data: { fileName, base64: Buffer.from(await response.arrayBuffer()).toString("base64") } };
  } catch {
    return { ok: false, error: "Chưa kết nối được API, hãy thử lại." };
  }
}

// Uploads the workbook to storage (purpose import_file, owned by the current account) and starts
// validation. Returns the job to poll with getImportAction.
export async function getImportFieldsAction(type: string): Promise<TransferResult<MappingField[]>> {
  const types = await call<Array<{ type: string; mappingFields?: MappingField[] }>>("GET", "/imports/types", undefined, "Không đọc được danh sách trường import.");
  if (!types.ok) return types;
  return { ok: true, data: types.data.find((item) => item.type === type)?.mappingFields ?? [] };
}

type ImportUpload = { file: {id:string}; partSize:number; urls:string[] };
export async function prepareExcelUpload(name:string,size:number):Promise<TransferResult<ImportUpload>> {
  if(typeof name!=="string"||!name.toLowerCase().endsWith(".xlsx")||!Number.isSafeInteger(size)||size<1||size>MAX_IMPORT_BYTES)
    return {ok:false,error:"Chọn file Excel .xlsx tối đa 100 MB."};
  const user=await getCurrentSessionUser();
  if(!user?.account)return {ok:false,error:"Phiên đăng nhập đã hết hạn, hãy đăng nhập lại."};
  return call<ImportUpload>("POST","/files/presign",{fileName:name,mimeType:XLSX_MIME,size,purpose:"import_file",ownerId:user.account.id,multipart:true},"Không khởi tạo được phiên tải file.");
}
export async function finishExcelUpload(type:string,id:string,options?:ImportOptions):Promise<TransferResult<ImportJobView>>{
  if(!/^[a-f0-9-]{36}$/i.test(id))return {ok:false,error:"Mã tệp không hợp lệ."};
  const completed=await call("POST",`/files/${id}/complete`,undefined,"Không ghép được các phần của tệp. Vui lòng chọn lại file.");
  if(!completed.ok)return completed;
  return call<ImportJobView>("POST","/imports",{type,fileId:id,...(options?{options}:{})},"Không bắt đầu được việc kiểm tra file.");
}

export async function getImportAction(id: string, page?: number) {
  return call<ImportJobView>("GET", `/imports/${encodeURIComponent(id)}${page ? `?page=${page}` : ""}`, undefined, "Không đọc được trạng thái import.");
}

export async function cancelImportAction(id: string) {
  return call<ImportJobView>("POST", `/imports/${encodeURIComponent(id)}/cancel`, {}, "Không hủy được import.");
}

export async function commitImportAction(id: string, skipInvalid: boolean) {
  return call<ImportJobView>("POST", `/imports/${encodeURIComponent(id)}/commit`, { skipInvalid }, "Không ghi được dữ liệu import.");
}

export async function startExportAction(type: string, params: Record<string, string> = {}) {
  return call<ExportJobView>("POST", "/exports", { type, params }, "Không bắt đầu được việc xuất file.");
}

export async function getExportAction(id: string) {
  return call<ExportJobView>("GET", `/exports/${encodeURIComponent(id)}`, undefined, "Không đọc được trạng thái xuất file.");
}

// CT-15. Resolve the job through the same owner and permission checks as GET /exports/:id.
// Return only the workbook and progress, so Chrome never navigates to the storage URL.
export async function getContractWorkbookAction(id: string): Promise<TransferResult<ExportJobView & { workbook?: Uint8Array<ArrayBuffer> }>> {
  const failure = { ok: false, error: "Không tải được file Excel hợp đồng. Vui lòng xuất lại." } as const;
  if (!/^[a-f0-9-]{36}$/i.test(id)) return failure;
  const result = await call<ExportJobView & { type: string }>("GET", `/exports/${id}`, undefined, "Không đọc được trạng thái xuất file.");
  if (!result.ok) return result;
  const job = result.data;
  if (job.type !== "contracts" || job.id !== id) return failure;
  const data = { id, status: job.status, rowCount: job.rowCount, fileName: job.fileName, downloadUrl: null, error: null };
  if (job.status !== "ready") return { ok: true, data };
  if (!job.downloadUrl) return failure;
  try {
    return { ok: true, data: { ...data, workbook: await readContractWorkbook(job.downloadUrl) } };
  } catch {
    return failure;
  }
}

export type MachineImportEntry={id:string;createdAt:string;updatedAt:string;totalRows:number;validRows:number;status:ImportJobView["status"];createdBy:{displayName:string|null};result:{created?:number;updated?:number}|null};
export type MachineImportDetail=MachineImportEntry&{fields:{header:string;key:string}[];rows:{row:number;values:Record<string,string|number>;unrecognizedType?:boolean;issues:string[]}[];issues:string[]};
const machineHistory="/attendance-devices/import-history";
export async function hideMachineImports(ids: string[]) {
  return call<{count:number}>("POST",machineHistory+"/remove",{ids},"Không thể xóa lịch sử nhập máy.");
}
export async function machineImportHistory(){return call<MachineImportEntry[]>("GET",machineHistory,undefined,"Không tải được lịch sử import.");}
export async function machineImportDetail(job:string){return call<MachineImportDetail>("GET",machineHistory+"?job="+encodeURIComponent(job),undefined,"Không đọc được tệp nguồn.");}
export async function machineImportErrors(job:string){return call<{base64:string}>("GET",machineHistory+"?errors=1&job="+encodeURIComponent(job),undefined,"Không xuất được tệp lỗi.");}

export type DeviceExportEntry = {
  available?: boolean;
  deleted?: boolean;
  id:string; createdAt:string; finishedAt:string|null; status:ExportJobView["status"];
  title?:string; rowCount:number|null; createdBy:{displayName:string|null}
};
export async function getRecentExports(page: number, type?: string, job?: string) {
  return call<{ items: DeviceExportEntry[]; total: number; page: number; limit: number }>(
    "GET", "/exports/recent?page=" + page + (type ? "&type=" + encodeURIComponent(type) : "") + (job ? "&job=" + encodeURIComponent(job) : ""), undefined, "Không tải được danh sách file export."
  );
}
export async function removeExports(ids: string[]) {
  return call<{ removed: number }>("POST", "/exports/remove", { ids }, "Không xóa được file export.");
}
export async function getDeviceExportHistory(){
  return call<DeviceExportEntry[]>("GET","/attendance-devices/export-history",undefined,"Không tải được lịch sử export máy chấm công.");
}

export type ContractExportField = { key: string; header: string; kind: string };
export async function getContractExportFields() {
  return call<ContractExportField[]>("GET", "/contracts/export/fields", undefined, "Không đọc được danh sách trường hợp đồng.");
}

export async function getContractExportHistory(page: number, query = "") {
  const filters = new URLSearchParams(query);
  filters.set("page", String(page));
  return call<{ items: DeviceExportEntry[]; total: number; page: number; limit: number }>(
    "GET", "/contracts/export/history?" + filters.toString(), undefined, "Không tải được lịch sử export hợp đồng."
  );
}

export async function getShiftPlanExportHistory(page: number, query = "") {
  const filters = new URLSearchParams(query);
  filters.set("page", String(page));
  return call<{ items: DeviceExportEntry[]; total: number; page: number; limit: number; authors: { id: string; name: string }[] }>(
    "GET", "/shift-planning/export-history?" + filters.toString(), undefined, "Không tải được lịch sử export phân ca."
  );
}

export type ContractMapping = {replace:boolean;fields:MappingField[];mapping:ImportOptions["mapping"];canPay:boolean};
export type ContractImportSummary = {
  id:string;type:string;createdAt:string;updatedAt:string;status:ImportJobView["status"];
  totalRows:number;success:number;validRows:number;owner:string;
};
export type ContractImportDetail = ContractImportSummary & {
  replace:boolean;error:string|null;issues:number;bad:number;
  columns:{key:string;header:string;column:string}[];
  rows:{row:number;name:string;cells:Record<string,string>;issues:{column:string;message:string}[]}[];
};
export async function contractImportFields(salary:boolean){
  return call<ContractMapping>("GET","/contracts/import/fields?type="+(salary?"contract-salaries":"contract-records"),undefined,"Không tải được cấu hình import.");
}
export async function contractImportHistory(page:number){
  return call<{items:ContractImportSummary[];total:number}>("GET","/contracts/import/history?page="+page,undefined,"Không tải được lịch sử import.");
}
export async function contractImportReport(id:string,page:number){
  return call<ContractImportDetail>("GET","/contracts/import/history/"+encodeURIComponent(id)+"?page="+page,undefined,"Không tải được chi tiết import.");
}
export async function contractImportErrors(id:string){
  return call<{fileName:string;base64:string}>("GET","/contracts/import/history/"+encodeURIComponent(id)+"/errors",undefined,"Không tải được file lỗi.");
}
export async function hideContractImport(id:string){
  return call<{id:string}>("POST","/contracts/import/history/"+encodeURIComponent(id)+"/hide",{},"Không xóa được lịch sử import.");
}
