import { BadRequestException } from "@nestjs/common";
import type { FilePurpose } from "./file-purposes";

export const RECORD_FILE_PURPOSES = ["employee_record_image", "employee_avatar", "employee_certificate"] as const satisfies readonly FilePurpose[];
export type RecordFilePurpose = (typeof RECORD_FILE_PURPOSES)[number];

export function isRecordFilePurpose(purpose: FilePurpose): purpose is RecordFilePurpose {
  return RECORD_FILE_PURPOSES.some(value => value === purpose);
}

// Profile images are opened inline, so require a direct upload and check the
// content before storing it. Certificates also allow ordinary document types.
export function validateRecordUpload(purpose: RecordFilePurpose, file: Express.Multer.File) {
  if (!file.size || !file.buffer.length) throw new BadRequestException("Không thể tải lên tệp rỗng.");
  if (purpose !== "employee_certificate" || file.mimetype.startsWith("image/")) {
    const bytes = file.buffer;
    const detected = bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" ? "image/png"
      : bytes.subarray(0, 3).toString("hex") === "ffd8ff" ? "image/jpeg"
      : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP" ? "image/webp" : null;
    if (detected !== file.mimetype) throw new BadRequestException("Ảnh không hợp lệ. Vui lòng chọn ảnh JPEG, PNG hoặc WebP.");
  }
  // Multipart form-data may deliver a UTF-8 Vietnamese filename as Latin-1.
  const name = file.originalname;
  const utf8 = Buffer.from(name, "latin1").toString("utf8");
  if (![...name].some(value => value.charCodeAt(0) > 255) && !utf8.includes("\uFFFD")) file.originalname = utf8;
  if (!file.originalname || file.originalname.length > 255 || file.originalname.includes("\0")) {
    throw new BadRequestException("Tên tệp không hợp lệ hoặc dài quá 255 ký tự.");
  }
}
