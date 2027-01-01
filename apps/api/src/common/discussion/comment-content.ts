import type { Prisma } from "@prisma/client";
import { BadRequestException, ConflictException, ServiceUnavailableException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { sanitizeFormattedText } from "../sanitize-formatted-text";
import { allowedMimeTypes, FILE_PURPOSES, safeFileSlug } from "../files/file-purposes";
import type { ObjectStorageService } from "../files/object-storage.service";
import type { PrismaService } from "../prisma/prisma.service";

export const COMMENT_FILE = "request_comment_attachment";
export type CommentPurpose = Extract<keyof typeof FILE_PURPOSES, `${string}_comment_attachment`>;
export const MAX_COMMENT_FILES = 5;
export const MAX_COMMENT_BYTES = 10 * 1024 * 1024;

// Keep a plain fallback for existing clients. Old, unformatted strings never become HTML.
export function commentContent(body: string, html?: string | null, hasFiles = false, limit = 5000) {
  let text = body.trim();
  let bodyHtml: string | null = null;
  if (html) {
    const clean = sanitizeFormattedText(html);
    text = clean.text;
    if (text) bodyHtml = clean.html;
  }
  if (!text && !hasFiles) throw new BadRequestException("Hãy nhập nội dung hoặc đính kèm tệp.");
  if ([...text].length > limit) throw new BadRequestException(`Thảo luận tối đa ${limit.toLocaleString("vi-VN")} ký tự.`);
  return { body: text, bodyHtml };
}

export async function commentAttachments(prisma: Pick<PrismaService, "storedFile">, commentIds: string[], purpose: CommentPurpose) {
  const { ownerType } = FILE_PURPOSES[purpose];
  type Attachment = { id: string; fileName: string; size: number };
  const result = new Map<string, Attachment[]>();
  if (!commentIds.length) return result;
  const rows = await prisma.storedFile.findMany({
    where: { purpose, ownerType, ownerId: { in: commentIds }, status: "ready" },
    select: { id: true, fileName: true, size: true, ownerId: true }, orderBy: { createdAt: "asc" }
  });
  for (const { ownerId, ...file } of rows) {
    if (ownerId) result.set(ownerId, [...(result.get(ownerId) ?? []), file]);
  }
  return result;
}

// Blobs stay pending until the comment and its audit record commit together. The standard
// pending-file sweeper reclaims uploads abandoned after an error, including a process crash.
async function stageCommentFiles(
  prisma: PrismaService, storage: ObjectStorageService | undefined, ownerId: string,
  files: Express.Multer.File[], purpose: CommentPurpose
) {
  if (!files.length) return [];
  if (!storage) throw new ServiceUnavailableException("Chưa thể lưu tệp thảo luận.");
  const { ownerType } = FILE_PURPOSES[purpose];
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
    const objectKey = [purpose, ownerId, id + "-" + safeFileSlug(fileName)].join("/");
    // Assign the uploader on commit, so the regular presigned-file completion flow cannot claim this upload.
    await prisma.storedFile.create({ data: { id, objectKey, fileName, bucket: storage.bucket, ownerType, ownerId,
      purpose, status: "pending", size: file.size, mimeType: file.mimetype } });
    const { etag } = await storage.put(objectKey, file.buffer, file.mimetype);
    await prisma.storedFile.update({ where: { id }, data: { checksum: etag } });
    ids.push(id);
  }
  return ids;
}

export async function withCommentFiles<T extends { id: string }>(prisma: PrismaService, rows: T[], purpose: CommentPurpose) {
  const files = await commentAttachments(prisma, rows.map(row => row.id), purpose);
  return rows.map(row => ({ ...row, attachments: files.get(row.id) ?? [] }));
}

// Check the parent before staging and again after storage I/O. Only publish files in
// the same transaction as the comment and its audit entry.
export async function prepareComment(
  prisma: PrismaService, storage: ObjectStorageService | undefined, purpose: CommentPurpose,
  body: string, html: string | undefined, uploads: Express.Multer.File[],
  edit?: { id: string; retained: { size: number }[] }
) {
  const limit = purpose === "contract_comment_attachment" || purpose === "appendix_comment_attachment" ? 4000 : 5000;
  const retained = edit?.retained ?? [];
  if (retained.length + uploads.length > MAX_COMMENT_FILES ||
      [...retained, ...uploads].reduce((sum, file) => sum + file.size, 0) > MAX_COMMENT_BYTES) {
    throw new BadRequestException("Chọn tối đa 5 tệp với tổng dung lượng không quá 10 MB.");
  }
  const content = commentContent(body, html, uploads.length + retained.length > 0, limit);
  const id = edit?.id ?? randomUUID();
  const fileIds = await stageCommentFiles(prisma, storage, id, uploads, purpose);
  return {
    data: { id, ...content }, fileIds,
    async publish(tx: Prisma.TransactionClient, uploadedById: string) {
      if (!fileIds.length) return;
      const result = await tx.storedFile.updateMany({
        where: { id: { in: fileIds }, purpose, ownerType: FILE_PURPOSES[purpose].ownerType, ownerId: id, status: "pending" },
        data: { status: "ready", uploadedById }
      });
      if (result.count !== fileIds.length) throw new ConflictException("Chưa lưu đủ tệp. Hãy gửi lại thảo luận.");
    }
  };
}
