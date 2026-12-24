import { uploadContractScanAction } from "./contract-actions";

export const scanTypes = "application/pdf,image/jpeg,image/png,image/webp";
export function scanError(file: File) {
  if (!file.size) return "Không thể tải tệp rỗng.";
  if (file.size > 10 * 1024 * 1024) return "Tệp quá lớn (tối đa 10 MB).";
  if (!scanTypes.split(",").includes(file.type)) return "Chỉ nhận PDF, JPEG, PNG hoặc WebP.";
}

export async function uploadScans(id: string, files: File[]) {
  const failed: string[] = [];
  for (const file of files) {
    const problem = scanError(file);
    if (problem) {
      failed.push(file.name + " – " + problem);
      continue;
    }
    const body = new FormData();
    body.append("file", file);
    try {
      const result = await uploadContractScanAction(id, body);
      if (!result.ok) failed.push(file.name + " – " + result.error);
    } catch {
      failed.push(file.name + " – Không xác nhận được kết quả. Hãy kiểm tra lại Đính kèm.");
    }
  }
  return failed;
}
