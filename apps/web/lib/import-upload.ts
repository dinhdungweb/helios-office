"use client";
import {
  prepareExcelUpload,
  finishExcelUpload,
  type TransferResult,
  type ImportJobView,
  type ImportOptions,
} from "./import-export-actions";
import { MAX_IMPORT_BYTES } from "./import-size";
import { mayImportDevice } from "./attendance-device-import-actions";
import { mayImportLeave } from "./leave-report-import-action";
import type { DeviceImportMapping } from "./attendance-device-import-format";
import type { LeaveColumnMapping } from "./leave-report-format";

export async function startImportAction(
  type: string,
  form: FormData,
  options?: ImportOptions,
  onProgress?: (percent: number) => void,
): Promise<TransferResult<ImportJobView>> {
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".xlsx"))
    return { ok: false, error: "Chọn file Excel .xlsx." };
  if (file.size > MAX_IMPORT_BYTES) return { ok: false, error: "File vượt quá 100 MB." };
  try {
    const ticket = await prepareExcelUpload(file.name, file.size);
    if (!ticket.ok) return ticket;
    const {
      file: { id },
      partSize,
      urls,
    } = ticket.data;
    if (!partSize || urls.length !== Math.ceil(file.size / partSize)) throw new Error();
    for (const [i, url] of urls.entries()) {
      const part = file.slice(i * partSize, (i + 1) * partSize);
      const response = await fetch(url, {
        method: "PUT",
        body: part,
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok)
        return { ok: false, error: "Không tải được phần " + (i + 1) + "/" + urls.length + ". Vui lòng thử lại." };
      onProgress?.(Math.round((100 * Math.min((i + 1) * partSize, file.size)) / file.size));
    }
    return await finishExcelUpload(type, id, options);
  } catch {
    return { ok: false, error: "Không tải được file lên kho lưu trữ. Vui lòng thử lại." };
  }
}
export async function startAttendanceTemplateImport(
  type: string,
  formData: FormData,
  templateId: string,
  month: string,
  mapping?: import("./import-export-actions").ImportOptions,
) {
  const options = { fromRow: 2, toRow: null, mapping: [], ...mapping, templateId, month };
  return startImportAction(type, formData, options);
}

export async function startDeviceImportAction(
  form: FormData,
  mapping: DeviceImportMapping[],
  from: number,
  to?: number,
): Promise<TransferResult<ImportJobView>> {
  if (!(await mayImportDevice())) return { ok: false, error: "Bạn không có quyền quản lý máy chấm công." };
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".xlsx"))
    return { ok: false, error: "Chọn file Excel .xlsx." };
  if (file.size > MAX_IMPORT_BYTES) return { ok: false, error: "File vượt quá 100 MB." };
  try {
    const { mapDeviceWorkbook } = await import("./attendance-device-workbook");
    const normalized = await mapDeviceWorkbook(await file.arrayBuffer(), mapping, from, to);
    const upload = new FormData();
    upload.set(
      "file",
      new File([new Uint8Array(normalized)], file.name, {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    return startImportAction("attendance-devices", upload);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Không đọc được file Excel." };
  }
}

export async function startLeaveImportAction(
  form: FormData,
  mapping: LeaveColumnMapping[],
  from: number,
  to?: number,
): Promise<TransferResult<ImportJobView>> {
  if (!(await mayImportLeave())) return { ok: false, error: "Bạn không có quyền điều chỉnh phép." };
  const file = form.get("file");
  if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith(".xlsx"))
    return { ok: false, error: "Chọn file Excel .xlsx." };
  if (file.size > MAX_IMPORT_BYTES) return { ok: false, error: "File vượt quá 100 MB." };
  try {
    const { mapLeaveWorkbook } = await import("./leave-report-workbook");
    const bytes = await mapLeaveWorkbook(await file.arrayBuffer(), mapping, from, to);
    const upload = new FormData();
    upload.set(
      "file",
      new File([new Uint8Array(bytes)], file.name, {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );
    return startImportAction("leave-report", upload);
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : "Không đọc được file.",
    };
  }
}
