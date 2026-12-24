import { BadRequestException } from "@nestjs/common";
import { validateRecordUpload } from "./employee-record-upload";

export const SCAN_LIMIT = 10 * 1024 * 1024;
const formats: Record<string, RegExp> = {
  "application/pdf": /\.pdf$/i,
  "image/jpeg": /\.jpe?g$/i,
  "image/png": /\.png$/i,
  "image/webp": /\.webp$/i,
};

export function scanName(value: string, mime: string) {
  const name = value.trim().normalize("NFC");
  if (
    name.length > 255 ||
    /[\\/<>:"|?*]/.test(name) ||
    [...name].some((c) => c.charCodeAt(0) < 32) ||
    !Object.hasOwn(formats, mime) ||
    !formats[mime].test(name) ||
    !name.slice(0, name.lastIndexOf(".")).replace(/[.\s]/g, "")
  ) {
    throw new BadRequestException("Tên tệp không hợp lệ. Chỉ nhận PDF, JPEG, PNG hoặc WebP đúng đuôi tệp.");
  }
  return name;
}

export function validateScan(file: Pick<Express.Multer.File, "originalname" | "mimetype" | "size" | "buffer">) {
  if (file.size !== file.buffer.length || file.size > SCAN_LIMIT)
    throw new BadRequestException("Tệp quá lớn (tối đa 10 MB).");
  validateRecordUpload("employee_certificate", file as Express.Multer.File);
  file.originalname = scanName(file.originalname, file.mimetype);
  if (
    file.mimetype === "application/pdf" &&
    (!file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-")) || !file.buffer.subarray(-1024).includes("%%EOF"))
  ) {
    throw new BadRequestException("Nội dung PDF không hợp lệ.");
  }
}
