import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { FILE_PURPOSES } from "../files/file-purposes";
import type { ObjectStorageService } from "../files/object-storage.service";
import type { PrismaService } from "../prisma/prisma.service";
import { commentAttachments, prepareComment, type CommentPurpose } from "./comment-content";
import { commentDeadline, readCommentSettings } from "./comment-settings";
import type { EditCommentDto } from "./thread.dto";

type Tx = Prisma.TransactionClient;
type Row = { id: string; authorId: string; createdAt: Date; updatedAt: Date };
type Draft = Awaited<ReturnType<typeof prepareComment>>;
export type RecordThread = { kind: "request" | "contract" | "appendix"; id: string };
const stale = "Bình luận đã thay đổi. Hãy tải lại để kiểm tra trước khi tiếp tục.";

// Replies always point directly at a root. Apply this to downloads as well as reads and writes.
export const visibleComment = {
  deletedAt: null,
  OR: [{ parentId: null }, { parent: { parentId: null, deletedAt: null } }]
} satisfies Prisma.CommentWhereInput;

export function commentRights(row: Pick<Row, "authorId" | "createdAt">, writerId: string | null, hours: number) {
  const mine = !!writerId && writerId === row.authorId;
  const editableUntil = mine ? commentDeadline(row.createdAt, hours) : null;
  const allowed = mine && (!editableUntil || Date.now() < editableUntil.getTime());
  return { editableUntil, canEdit: allowed, canDelete: allowed };
}

async function requireOpenWindow(db: Tx, createdAt: Date) {
  const { commentEditLimitHours } = await readCommentSettings(db);
  const until = commentDeadline(createdAt, commentEditLimitHours);
  if (until && Date.now() >= until.getTime()) {
    throw new ForbiddenException("Đã hết thời gian sửa hoặc xóa bình luận này.");
  }
}

function findRecordComment(db: Tx, record: RecordThread, id: string) {
  const where = { id, ...visibleComment };
  const select = { id: true, parentId: true, authorId: true, createdAt: true, updatedAt: true };
  switch (record.kind) {
    case "request": return db.requestComment.findFirst({ where: { ...where, requestId: record.id }, select });
    case "contract": return db.contractComment.findFirst({ where: { ...where, contractId: record.id }, select });
    case "appendix": return db.contractAppendixComment.findFirst({ where: { ...where, appendixId: record.id }, select });
  }
}

export async function replyRoot(db: Tx, record: RecordThread, parentId?: string) {
  if (!parentId) return;
  const parent = await findRecordComment(db, record, parentId);
  if (!parent) throw new NotFoundException("Không tìm thấy bình luận cần trả lời.");
  return parent.parentId ?? parent.id;
}

export async function ownedFiles(db: Tx, purpose: CommentPurpose, row: Row, authorId: string, version?: string) {
  if (row.authorId !== authorId) throw new ForbiddenException("Bạn chỉ có thể sửa hoặc xóa bình luận của mình.");
  await requireOpenWindow(db, row.createdAt);
  if (version != null && Date.parse(version) !== row.updatedAt.getTime()) throw new ConflictException(stale);
  return db.storedFile.findMany({
    where: { ownerId: row.id, purpose, ownerType: FILE_PURPOSES[purpose].ownerType, status: "ready" },
    select: { id: true, size: true }
  });
}

export async function prepareEdit(prisma: PrismaService, storage: ObjectStorageService | undefined,
  purpose: CommentPurpose, id: string, files: { id: string; size: number }[], dto: EditCommentDto, uploads: Express.Multer.File[]) {
  const remove = dto.removeFileIds ?? [];
  const retained = files.filter(file => !remove.includes(file.id));
  if (retained.length + remove.length !== files.length) throw new BadRequestException("Tệp không thuộc bình luận này.");
  const draft = await prepareComment(prisma, storage, purpose, dto.body ?? "", dto.bodyHtml, uploads, { id, retained });
  return { remove, draft };
}

type WriteData = { body: string; bodyHtml: string | null; updatedAt: Date; editedAt?: Date; deletedAt?: Date };

// The owner service supplies the scoped version check and writes the audit in this same transaction.
export async function commitCommentChange(tx: Tx, purpose: CommentPurpose, row: Row, accountId: string,
  fileCount: number, remove: string[], draft: Draft | undefined, write: (data: WriteData) => Promise<{ count: number }>) {
  await requireOpenWindow(tx, row.createdAt);
  const now = new Date(Math.max(Date.now(), row.updatedAt.getTime() + 1));
  const changed = await write(draft
    ? { body: draft.data.body, bodyHtml: draft.data.bodyHtml, editedAt: now, updatedAt: now }
    : { body: "", bodyHtml: null, deletedAt: now, updatedAt: now });
  if (changed.count !== 1) throw new ConflictException(stale);
  if (remove.length) {
    const detached = await tx.storedFile.updateMany({
      where: { id: { in: remove }, ownerId: row.id, ownerType: FILE_PURPOSES[purpose].ownerType, purpose, status: "ready" },
      data: { status: "pending", ownerId: null, uploadedById: null }
    });
    if (detached.count !== remove.length) throw new ConflictException(stale);
  }
  if (!draft) return null;
  await draft.publish(tx, accountId);
  const attachments = fileCount > remove.length || draft.fileIds.length
    ? (await commentAttachments(tx, [row.id], purpose)).get(row.id) ?? []
    : [];
  return { ...draft.data, updatedAt: now, editedAt: now, attachments };
}

export type CommentAudit = { commentId: string; removedFileIds: string[]; addedFileIds: string[] };

export async function changeRecordComment(
  prisma: PrismaService, storage: ObjectStorageService | undefined, record: RecordThread,
  authorId: string, accountId: string, id: string, version: string, edit: EditCommentDto | undefined,
  uploads: Express.Multer.File[], lockAndCheck: (tx: Tx) => Promise<void>,
  audit: (tx: Tx, details: CommentAudit) => Promise<unknown>
) {
  if (!version || !Number.isFinite(Date.parse(version))) throw new BadRequestException("Thiếu phiên bản bình luận.");
  const purpose = `${record.kind}_comment_attachment` as const;
  const row = await findRecordComment(prisma, record, id);
  if (!row) throw new NotFoundException("Không tìm thấy bình luận.");
  const files = await ownedFiles(prisma, purpose, row, authorId, version);
  const { remove, draft } = edit
    ? await prepareEdit(prisma, storage, purpose, id, files, edit, uploads)
    : { remove: files.map(file => file.id), draft: undefined };
  return prisma.$transaction(async tx => {
    await lockAndCheck(tx);
    const where = { id, authorId, updatedAt: row.updatedAt, ...visibleComment };
    const saved = await commitCommentChange(tx, purpose, row, accountId, files.length, remove, draft, data => {
      switch (record.kind) {
        case "request": return tx.requestComment.updateMany({ where: { ...where, requestId: record.id }, data });
        case "contract": return tx.contractComment.updateMany({ where: { ...where, contractId: record.id }, data });
        case "appendix": return tx.contractAppendixComment.updateMany({ where: { ...where, appendixId: record.id }, data });
      }
    });
    await audit(tx, { commentId: id, removedFileIds: remove, addedFileIds: draft?.fileIds ?? [] });
    return saved ? { ...saved, recordId: record.id } : { id };
  });
}
