import { ForbiddenException, Injectable, NotFoundException, type OnModuleInit } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { prepareComment, withCommentFiles } from "../../common/discussion/comment-content";
import { commentPolicy } from "../../common/discussion/comment-policy";
import { FilesService } from "../../common/files/files.service";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";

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
        where: { id, post: visiblePosts() }, select: { id: true }
      })
    ));
  }

  async findFeed(user: AuthenticatedUser) {
    if (!user.account) throw new ForbiddenException();
    const posts = await this.prisma.post.findMany({
      where: visiblePosts(), orderBy: [{ publishedAt: "desc" }, { id: "asc" }],
      select: {
        id: true, authorId: true, scope: true, title: true, body: true, requiresAck: true,
        publishedAt: true, createdAt: true, _count: { select: { reactions: true, comments: true } }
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
    await this.readable(user, postId);
    const rows = await this.prisma.comment.findMany({
      where: { postId, post: visiblePosts() }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, authorId: true, body: true, bodyHtml: true, createdAt: true }
    });
    if (!rows.length) return [];
    const [authors, messages] = await Promise.all([
      this.prisma.userAccount.findMany({
        where: { id: { in: [...new Set(rows.map(row => row.authorId))] } }, select: { id: true, displayName: true }
      }),
      withCommentFiles(this.prisma, rows, purpose)
    ]);
    const names = new Map(authors.map(author => [author.id, author.displayName]));
    return messages.map(({ authorId, createdAt, ...row }) => ({
      ...row, at: createdAt, author: { fullName: names.get(authorId) ?? "Nhân viên" }
    }));
  }

  async addComment(user: AuthenticatedUser, id: string, body: string, html?: string, uploads: Express.Multer.File[] = []) {
    const account = await this.readable(user, id);
    const draft = await prepareComment(this.prisma, this.storage, purpose, body, html, uploads);
    return this.prisma.$transaction(async tx => {
      await this.readable(user, id, tx);
      const comment = await tx.comment.create({
        data: { ...draft.data, postId: id, authorId: account.id }, select: { id: true }
      });
      await draft.publish(tx, account.id);
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: account.employeeId, action: "post.comment", entityType: "Post", entityId: id,
        afterValue: { commentId: comment.id, fileIds: draft.fileIds }
      } });
      return comment;
    });
  }
}
