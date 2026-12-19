import { BadRequestException } from "@nestjs/common";
import { isUUID } from "class-validator";
import type { RecordFilePurpose } from "../../common/files/employee-record-upload";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";

type Pictures = { frontFileId?: string | null; backFileId?: string | null };
type FileStore = Pick<PrismaService, "storedFile">;

// A new attachment must come from the signer, for this employee and this slot
// type. A PATCH omitting the field preserves it, null explicitly detaches it.
export async function validateRecordFiles(
  db: FileStore, user: AuthenticatedUser | undefined, employeeId: string,
  purpose: RecordFilePurpose, values: (string | null | undefined)[]
) {
  const ids = values.filter((id): id is string => id != null);
  if (!ids.length) return;
  const uploader = user?.account?.id;
  if (!uploader || new Set(ids).size !== ids.length || ids.some(id => !isUUID(id, "4")) ||
    await db.storedFile.count({
      where: { id: { in: ids }, purpose, ownerType: "Employee", ownerId: employeeId, uploadedById: uploader, status: "ready" }
    }) !== ids.length) {
    throw new BadRequestException("Tệp không hợp lệ hoặc không thuộc hồ sơ này. Vui lòng chọn lại tệp.");
  }
}

export async function validateIdentityPictures(
  db: FileStore, user: AuthenticatedUser, employeeId: string, pictures: Pictures, kind: string
) {
  const { frontFileId, backFileId } = pictures;
  if ((frontFileId && !["national_id", "passport", "relative"].includes(kind)) ||
      (backFileId && !["national_id", "relative"].includes(kind))) {
    throw new BadRequestException("Loại giấy tờ này không hỗ trợ ảnh đã chọn.");
  }
  await validateRecordFiles(db, user, employeeId, "employee_record_image", [frontFileId, backFileId]);
}

// Existing external avatars remain supported. Local avatars must be the exact
// authenticated route for a newly uploaded employee_avatar owned by this user.
export async function validateEmployeeAvatar(
  db: FileStore, user: AuthenticatedUser | undefined, employeeId: string | undefined, value: string | null | undefined
) {
  if (!value) return;
  const local = /^\/api\/files\/([\da-f-]+)$/i.exec(value);
  if (local && employeeId) {
    return validateRecordFiles(db, user, employeeId, "employee_avatar", [local[1]]);
  }
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !["https:", "http:"].includes(url.protocol) || url.pathname.startsWith("/api/files/")) {
    throw new BadRequestException("Vui lòng chọn ảnh đại diện thuộc hồ sơ này.");
  }
}

export async function recordFileNames(
  db: FileStore, employeeId: string, purpose: RecordFilePurpose, values: Array<string | null | undefined>
) {
  const ids = values.filter((id): id is string => !!id);
  if (ids.length === 0) return new Map<string, string>();
  const files = await db.storedFile.findMany({
    where: { id: { in: ids }, purpose, ownerId: employeeId, ownerType: "Employee", status: "ready" },
    select: { id: true, fileName: true }
  });
  return new Map(files.map(file => [file.id, file.fileName]));
}

export function pictureMetadata(row: Pictures, names: Map<string, string>) {
  const frontFileId = row.frontFileId && names.has(row.frontFileId) ? row.frontFileId : null;
  const backFileId = row.backFileId && names.has(row.backFileId) ? row.backFileId : null;
  return {
    frontFileId, backFileId,
    frontFileName: frontFileId ? names.get(frontFileId) : null,
    backFileName: backFileId ? names.get(backFileId) : null
  };
}
