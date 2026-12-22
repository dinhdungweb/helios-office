import { CONTRACT_XLSX_MIME } from "./contract-workbook";
import { getContractWorkbookAction } from "./import-export-actions";

// Keep storage URLs server-side. History always requests fresh, owner-checked bytes.
export async function downloadContractFile(id: string) {
  const result = await getContractWorkbookAction(id);
  if (!result.ok) return result.error;
  const { workbook, fileName } = result.data;
  if (!workbook) return "File không còn khả dụng.";
  const link = document.createElement("a");
  link.download = fileName || "hop-dong-lao-dong.xlsx";
  const url = URL.createObjectURL(new Blob([workbook], { type: CONTRACT_XLSX_MIME }));
  link.href = url;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  return "";
}
