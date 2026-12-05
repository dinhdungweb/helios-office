"use server";
import { getDeviceAccess } from "./attendance-module";
import { startImportAction, type ImportJobView, type TransferResult } from "./import-export-actions";
import { deviceImportTemplate, mapDeviceWorkbook } from "./attendance-device-workbook";
import type { DeviceImportMapping } from "./attendance-device-import-format";

export async function deviceImportTemplateAction(): Promise<TransferResult<{fileName:string;base64:string}>> {
  if (!(await getDeviceAccess()).devices) return {ok:false,error:"Bạn không có quyền quản lý máy chấm công."};
  return {ok:true,data:{fileName:"mau-may-cham-cong.xlsx",base64:(await deviceImportTemplate()).toString("base64")}};
}
export async function startDeviceImportAction(form: FormData, mapping: DeviceImportMapping[], from: number, to?: number): Promise<TransferResult<ImportJobView>> {
  if (!(await getDeviceAccess()).devices) return {ok:false,error:"Bạn không có quyền quản lý máy chấm công."};
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".xlsx")) return {ok:false,error:"Chọn file Excel .xlsx."};
  if (file.size > 25 * 1024 * 1024) return {ok:false,error:"File vượt quá 25 MB."};
  try {
    const normalized = await mapDeviceWorkbook(await file.arrayBuffer(),mapping,from,to);
    const upload = new FormData(); upload.set("file",new File([new Uint8Array(normalized)],file.name,{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
    return startImportAction("attendance-devices",upload);
  } catch (e) { return {ok:false,error:e instanceof Error ? e.message : "Không đọc được file Excel."}; }
}
