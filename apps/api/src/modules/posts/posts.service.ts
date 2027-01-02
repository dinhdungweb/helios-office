import { ForbiddenException, Injectable, NotFoundException, type OnModuleInit } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { prepareComment, withCommentFiles } from "../../common/discussion/comment-content";
import { commentPolicy } from "../../common/discussion/comment-policy";
import { commitCommentChange, commentRights, ownedFiles, prepareEdit, visibleComment } from "../../common/discussion/comment-thread";
import { readCommentSettings } from "../../common/discussion/comment-settings";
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
    return messages.map(({ authorId, createdAt, ...row }) => {
      const person = people.get(authorId);
      return { ...row, at: createdAt, ...commentRights({ authorId, createdAt }, account.id, commentEditLimitHours), author: {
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
    const files = await ownedFiles(this.prisma, purpose, { ...row, id }, user.account.id, version);
    return { ...row, id, files, actorId: user.account.employeeId };
  }

  async editComment(user: AuthenticatedUser, id: string, dto: EditPostCommentDto, uploads: Express.Multer.File[] = []) {
    const row = await this.ownComment(user, id, dto.updatedAt);
    const { remove, draft } = await prepareEdit(this.prisma, this.storage, purpose, id, row.files, dto, uploads);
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
      const saved = await commitCommentChange(tx, purpose, row, authorId, row.files.length, remove, draft, data =>
        tx.comment.updateMany({ where: { id, authorId, postId, updatedAt, ...visibleComment, post: visiblePosts() }, data })
      );
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId, action: draft ? "post.comment.edit" : "post.comment.delete",
        entityType: "Post", entityId: postId,
        afterValue: { commentId: id, removedFileIds: remove, addedFileIds: draft?.fileIds ?? [] }
      } });
      return saved ? { ...saved, postId } : { id };
    });
  }
}
