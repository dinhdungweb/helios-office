"use server";
import { getRequestAccess } from "./request-api";
import {
  startImportAction,
  type ImportJobView,
  type TransferResult,
} from "./import-export-actions";
import { mapLeaveWorkbook } from "./leave-report-workbook";
import type { LeaveColumnMapping } from "./leave-report-format";
export async function startLeaveImportAction(
  form: FormData,
  mapping: LeaveColumnMapping[],
  from: number,
  to?: number,
): Promise<TransferResult<ImportJobView>> {
  if (!(await getRequestAccess()).canManageLeave)
    return { ok: false, error: "Bạn không có quyền điều chỉnh phép." };
  const file = form.get("file");
  if (
    !(file instanceof File) ||
    !file.size ||
    !file.name.toLowerCase().endsWith(".xlsx")
  )
    return { ok: false, error: "Chọn file Excel .xlsx." };
  if (file.size > 25 * 1024 * 1024)
    return { ok: false, error: "File vượt quá25MB." };
  try {
    const bytes = await mapLeaveWorkbook(
      await file.arrayBuffer(),
      mapping,
      from,
      to,
    );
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
