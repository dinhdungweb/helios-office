import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, type OnModuleInit } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { commentAttachments, prepareComment, withCommentFiles } from "../../common/discussion/comment-content";
import { commentPolicy } from "../../common/discussion/comment-policy";
import { commentDeadline, readCommentSettings } from "../../common/discussion/comment-settings";
import { FilesService } from "../../common/files/files.service";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { EditPostCommentDto } from "./post-comment.dto";

// WP-04 has no department/group audience records yet. Do not infer one from the author.
function visiblePosts(): Prisma.PostWhereInput {
  return { scope: "company", publishedAt: { lte: new Date() } };
}

const purpose = "post_comment_attachment";
const stale = "Bình luận đã thay đổi. Hãy tải lại để kiểm tra trước khi tiếp tục.";

async function requireOpenWindow(db: Prisma.TransactionClient, createdAt: Date) {
  const { commentEditLimitHours } = await readCommentSettings(db);
  const until = commentDeadline(createdAt, commentEditLimitHours);
  if (until && Date.now() >= until.getTime()) {
    throw new ForbiddenException("Đã hết thời gian sửa hoặc xóa bình luận này.");
  }
}

// Every reply belongs directly to a root. Removing that root hides the whole
// thread, including downloads, without erasing another author's records.
const visibleComment = {
  deletedAt: null,
  OR: [{ parentId: null }, { parent: { parentId: null, deletedAt: null } }]
} satisfies Prisma.CommentWhereInput;

@Injectable()
export class PostsService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly storage: ObjectStorageService,
    private readonly files: FilesService
  ) {}

  onModuleInit() {
    this.files.registerPolicy(commentPolicy(purpose, async (user, id) =>
      !!user.account && !!await this.prisma.comment.findFirst({
        where: { id, ...visibleComment, post: visiblePosts() }, select: { id: true }
      })
    ));
  }

  async findFeed(user: AuthenticatedUser) {
    if (!user.account) throw new ForbiddenException();
    const posts = await this.prisma.post.findMany({
      where: visiblePosts(), orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
      select: {
        id: true, authorId: true, scope: true, title: true, body: true, requiresAck: true,
        publishedAt: true, createdAt: true, _count: { select: { reactions: true, comments: { where: visibleComment } } }
      }
    });
    if (!posts.length) return [];
    const authors = await this.prisma.employee.findMany({
      where: { id: { in: [...new Set(posts.map(post => post.authorId))] } }, select: { id: true, fullName: true }
    });
    const names = new Map(authors.map(author => [author.id, author.fullName]));
    return posts.map(({ _count, ...post }) => ({
      ...post, authorName: names.get(post.authorId) ?? "Nhân viên", ..._count
    }));
  }

  private async readable(user: AuthenticatedUser, id: string, db: Prisma.TransactionClient = this.prisma) {
    if (!user.account) throw new ForbiddenException();
    const row = await db.post.findFirst({ where: { id, ...visiblePosts() }, select: { id: true } });
    if (!row) throw new NotFoundException("Không tìm thấy bài viết.");
    return user.account;
  }

  async comments(user: AuthenticatedUser, postId: string) {
    const account = await this.readable(user, postId);
    const rows = await this.prisma.comment.findMany({
      where: { postId, ...visibleComment, post: visiblePosts() }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, parentId: true, authorId: true, body: true, bodyHtml: true,
        createdAt: true, updatedAt: true, editedAt: true }
    });
    if (!rows.length) return [];
    const [authors, messages, { commentEditLimitHours }] = await Promise.all([
      this.prisma.userAccount.findMany({
        where: { id: { in: [...new Set(rows.map(row => row.authorId))] } },
        select: { id: true, displayName: true, employee: { select: {
          fullName: true, avatarUrl: true, department: { select: { name: true } }
        } } }
      }),
      withCommentFiles(this.prisma, rows, purpose),
      readCommentSettings(this.prisma)
    ]);
    const people = new Map(authors.map(person => [person.id, person]));
    const now = Date.now();
    return messages.map(({ authorId, createdAt, ...row }) => {
      const person = people.get(authorId);
      const mine = authorId === account.id;
      const editableUntil = mine ? commentDeadline(createdAt, commentEditLimitHours) : null;
      const allowed = mine && (!editableUntil || now < editableUntil.getTime());
      return { ...row, at: createdAt, editableUntil, canEdit: allowed, canDelete: allowed, author: {
        fullName: person?.employee?.fullName ?? person?.displayName ?? "Nhân viên",
        avatarUrl: person?.employee?.avatarUrl, department: person?.employee?.department.name
      } };
    });
  }

  private async checkParent(db: Prisma.TransactionClient, postId: string, parentId?: string) {
    if (!parentId) return;
    const parent = await db.comment.findFirst({
      where: { id: parentId, postId, ...visibleComment }, select: { id: true, parentId: true }
    });
    if (!parent) throw new NotFoundException("Không tìm thấy bình luận cần trả lời.");
    return parent.parentId ?? parent.id;
  }

  async addComment(user: AuthenticatedUser, id: string, body: string, html?: string,
    uploads: Express.Multer.File[] = [], parentId?: string) {
    const account = await this.readable(user, id);
    await this.checkParent(this.prisma, id, parentId);
    const draft = await prepareComment(this.prisma, this.storage, purpose, body, html, uploads);
    return this.prisma.$transaction(async tx => {
      await this.readable(user, id, tx);
      const rootId = await this.checkParent(tx, id, parentId);
      const comment = await tx.comment.create({
        data: { ...draft.data, postId: id, authorId: account.id, parentId: rootId }, select: { id: true }
      });
      await draft.publish(tx, account.id);
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: account.employeeId, action: parentId ? "post.comment.reply" : "post.comment",
        entityType: "Post", entityId: id,
        afterValue: { commentId: comment.id, fileIds: draft.fileIds,
          ...(rootId ? { parentId: rootId, repliedToId: parentId } : {}) }
      } });
      return comment;
    });
  }

  private async ownComment(user: AuthenticatedUser, id: string, version?: string) {
    if (!user.account) throw new ForbiddenException();
    const row = await this.prisma.comment.findFirst({
      where: { id, ...visibleComment, post: visiblePosts() },
      select: { postId: true, authorId: true, createdAt: true, updatedAt: true }
    });
    if (!row) throw new NotFoundException("Không tìm thấy bình luận.");
    if (row.authorId !== user.account.id) throw new ForbiddenException("Bạn chỉ có thể sửa hoặc xóa bình luận của mình.");
    await requireOpenWindow(this.prisma, row.createdAt);
    if (version != null && new Date(version).getTime() !== row.updatedAt.getTime()) throw new ConflictException(stale);
    const files = await this.prisma.storedFile.findMany({
      where: { ownerId: id, purpose, ownerType: "Comment", status: "ready" },
      select: { id: true, size: true }
    });
    return { ...row, id, files, actorId: user.account.employeeId };
  }

  async editComment(user: AuthenticatedUser, id: string, dto: EditPostCommentDto, uploads: Express.Multer.File[] = []) {
    const row = await this.ownComment(user, id, dto.updatedAt);
    const remove = dto.removeFileIds ?? [];
    const retained = row.files.filter(file => !remove.includes(file.id));
    if (retained.length + remove.length !== row.files.length) throw new BadRequestException("Tệp không thuộc bình luận này.");
    const draft = await prepareComment(this.prisma, this.storage, purpose, dto.body ?? "", dto.bodyHtml, uploads, { id, retained });
    return this.changeComment(row, remove, draft);
  }

  async deleteComment(user: AuthenticatedUser, id: string, version?: string) {
    const row = await this.ownComment(user, id, version);
    return this.changeComment(row, row.files.map(file => file.id));
  }

  private async changeComment(row: Awaited<ReturnType<PostsService["ownComment"]>>, remove: string[],
    draft?: Awaited<ReturnType<typeof prepareComment>>) {
    const { id, authorId, postId, actorId, updatedAt } = row;
    return this.prisma.$transaction(async tx => {
      // Uploads can cross the deadline, or an admin may shorten the window in the meantime.
      await requireOpenWindow(tx, row.createdAt);
      const now = new Date(Math.max(Date.now(), updatedAt.getTime() + 1));
      const changed = await tx.comment.updateMany({
        where: { id, authorId, postId, updatedAt, ...visibleComment, post: visiblePosts() },
        data: draft ? { body: draft.data.body, bodyHtml: draft.data.bodyHtml, editedAt: now, updatedAt: now }
          : { body: "", bodyHtml: null, deletedAt: now, updatedAt: now }
      });
      if (changed.count !== 1) throw new ConflictException(stale);
      if (remove.length) {
        // Revoke download and upload completion atomically. The file sweeper reclaims detached blobs.
        const detached = await tx.storedFile.updateMany({
          where: { id: { in: remove }, ownerId: id, ownerType: "Comment", purpose, status: "ready" },
          data: { status: "pending", ownerId: null, uploadedById: null }
        });
        if (detached.count !== remove.length) throw new ConflictException(stale);
      }
      await draft?.publish(tx, authorId);
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId, action: draft ? "post.comment.edit" : "post.comment.delete",
        entityType: "Post", entityId: postId,
        afterValue: { commentId: id, removedFileIds: remove, addedFileIds: draft?.fileIds ?? [] }
      } });
      if (!draft) return { id };

      // Return the sanitized content and version from this write. Read any ready
      // attachments in the same transaction, after publishing and detaching files.
      const attachments = row.files.length > remove.length || draft.fileIds.length
        ? (await commentAttachments(tx, [id], purpose)).get(id) ?? []
        : [];
      return { ...draft.data, postId, updatedAt: now, editedAt: now, attachments };
    });
  }
}
