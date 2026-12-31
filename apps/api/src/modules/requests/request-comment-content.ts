import { BadRequestException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { sanitizeFormattedText } from "../../common/sanitize-formatted-text";
import { allowedMimeTypes, FILE_PURPOSES, safeFileSlug } from "../../common/files/file-purposes";
import type { ObjectStorageService } from "../../common/files/object-storage.service";
import type { PrismaService } from "../../common/prisma/prisma.service";

export const COMMENT_FILE = "request_comment_attachment";
const ownerType = FILE_PURPOSES[COMMENT_FILE].ownerType;

// Keep a plain fallback for existing clients. Old, unformatted strings never become HTML.
export function commentContent(body: string, html?: string | null, hasFiles = false) {
  let text = body.trim();
  let bodyHtml: string | null = null;
  if (html) {
    const clean = sanitizeFormattedText(html);
    text = clean.text;
    if (text) bodyHtml = clean.html;
  }
  if (!text && !hasFiles) throw new BadRequestException("Hãy nhập nội dung hoặc đính kèm tệp.");
  if ([...text].length > 5000) throw new BadRequestException("Thảo luận tối đa 5.000 ký tự.");
  return { body: text, bodyHtml };
}

export async function commentAttachments(prisma: PrismaService, commentIds: string[]) {
  type Attachment = { id: string; fileName: string; size: number };
  const result = new Map<string, Attachment[]>();
  if (!commentIds.length) return result;
  const rows = await prisma.storedFile.findMany({
    where: { purpose: COMMENT_FILE, ownerType, ownerId: { in: commentIds }, status: "ready" },
    select: { id: true, fileName: true, size: true, ownerId: true }, orderBy: { createdAt: "asc" }
  });
  for (const { ownerId, ...file } of rows) {
    if (ownerId) result.set(ownerId, [...(result.get(ownerId) ?? []), file]);
  }
  return result;
}

// Blobs stay pending until the comment and its audit record commit together. The standard
// pending-file sweeper reclaims uploads abandoned after an error, including a process crash.
export async function stageCommentFiles(prisma: PrismaService, storage: ObjectStorageService, ownerId: string, files: Express.Multer.File[]) {
  if (files.length > 5 || files.reduce((sum, file) => sum + file.size, 0) > 10 * 1024 * 1024) {
    throw new BadRequestException("Chọn tối đa 5 tệp với tổng dung lượng không quá 10 MB.");
  }
  const inputs = files.map(file => {
    if (!file.size || !allowedMimeTypes(COMMENT_FILE).includes(file.mimetype)) {
      throw new BadRequestException("Chỉ nhận ảnh JPG, PNG, WebP, tệp PDF, Word hoặc Excel có nội dung.");
    }
    const decoded = Buffer.from(file.originalname, "latin1").toString("utf8");
    const original = /[\u0100-\uFFFF]/.test(file.originalname) || decoded.includes("�") ? file.originalname : decoded;
    const fileName = original.split(/[\\/]/).pop()?.trim();
    if (!fileName || fileName.length > 255 || /\p{Cc}/u.test(fileName)) throw new BadRequestException("Tên tệp không hợp lệ.");
    return { file, fileName };
  });
  const ids: string[] = [];
  for (const { file, fileName } of inputs) {
    const id = randomUUID();
    const objectKey = [COMMENT_FILE, ownerId, id + "-" + safeFileSlug(fileName)].join("/");
    // Assign the uploader on commit, so the regular presigned-file completion flow cannot claim this upload.
    await prisma.storedFile.create({ data: { id, objectKey, fileName, bucket: storage.bucket, ownerType, ownerId,
      purpose: COMMENT_FILE, status: "pending", size: file.size, mimeType: file.mimetype } });
    const { etag } = await storage.put(objectKey, file.buffer, file.mimetype);
    await prisma.storedFile.update({ where: { id }, data: { checksum: etag } });
    ids.push(id);
  }
  return ids;
}
