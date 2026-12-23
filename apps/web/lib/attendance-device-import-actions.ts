"use server";
import { getDeviceAccess } from "./attendance-module";
import { type TransferResult } from "./import-export-actions";
import { deviceImportTemplate } from "./attendance-device-workbook";


export async function deviceImportTemplateAction(): Promise<TransferResult<{fileName:string;base64:string}>> {
  if (!(await getDeviceAccess()).devices) return {ok:false,error:"Bạn không có quyền quản lý máy chấm công."};
  return {ok:true,data:{fileName:"mau-may-cham-cong.xlsx",base64:(await deviceImportTemplate()).toString("base64")}};
}
export async function mayImportDevice(){return !!(await getDeviceAccess()).devices;}
