import { ForbiddenException, NotFoundException } from "@nestjs/common";
import type { StoredFile } from "@prisma/client";
import type { FileAccessPolicy } from "../../common/files/file-access-policy";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PostsService } from "./posts.service";

const author = { account: { id: "account", employeeId: "employee" } } as AuthenticatedUser;
const upload = { originalname: "qa.pdf", size: 4, buffer: Buffer.from("%PDF"), mimetype: "application/pdf" } as Express.Multer.File;
function setupPost() {
  const storedFile = { create: jest.fn(), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), findMany: jest.fn().mockResolvedValue([]) };
  const post = { findFirst: jest.fn().mockResolvedValue({ id: "p" }), findMany: jest.fn().mockResolvedValue([]) };
  const comment = {
    create: jest.fn(async ({ data }) => ({ id: data.id })), findFirst: jest.fn(),
    findMany: jest.fn().mockResolvedValue([{ id: "c", body: "<b>old</b>", bodyHtml: null, authorId: "account" }])
  };
  const tx = { storedFile, post, comment, auditLog: { create: jest.fn() } };
  const db = { ...tx, $transaction: jest.fn(fn => fn(tx)), userAccount: { findMany: async () => [{ id: "account", displayName: "QA" }] } };
  const storage = { bucket: "qa", put: jest.fn().mockResolvedValue({ etag: "tag" }) };
  const files = { registerPolicy: jest.fn() };
  const service = new PostsService(db as never, { contextFields: () => ({}) } as never, storage as never, files as never);
  service.onModuleInit();
  return { service, tx, db, storage, policy: files.registerPolicy.mock.calls[0][0] as FileAccessPolicy };
}

describe("WP-01 / WP-06 company discussion", () => {
  const published = { scope: "company", publishedAt: { lte: expect.any(Date) } };

  it("applies the same audience to feed, comments and file reads", async () => {
    const { service, db, policy } = setupPost();
    await service.findFeed(author);
    expect(db.post.findMany.mock.calls[0][0].where).toEqual(published);
    const rows = await service.comments(author, "p");
    expect(db.post.findFirst.mock.calls[0][0].where).toEqual({ id: "p", ...published });
    expect(db.comment.findMany.mock.calls[0][0].where).toEqual({ postId: "p", post: published });
    expect(rows[0]).toMatchObject({ author: { fullName: "QA" }, body: "<b>old</b>", bodyHtml: null });
    const file = { ownerType: "Comment", ownerId: "c", purpose: "post_comment_attachment" } as StoredFile;
    expect(await policy.canRead(author, file)).toBe(false);
    expect(db.comment.findFirst.mock.calls[0][0].where).toEqual({ id: "c", post: published });
    db.comment.findFirst.mockResolvedValueOnce({ id: "c" });
    expect(await policy.canRead(author, file)).toBe(true);
    expect(await policy.canRead(author, { ...file, ownerType: "Post" })).toBe(false);
  });

  it("rejects unlinked accounts and invisible posts before storing any data", async () => {
    const { service, db, storage } = setupPost();
    await expect(service.findFeed({ account: null } as AuthenticatedUser)).rejects.toThrow(ForbiddenException);
    db.post.findFirst.mockResolvedValue(null);
    await expect(service.comments(author, "p")).rejects.toThrow(NotFoundException);
    await expect(service.addComment(author, "p", "", undefined, [upload])).rejects.toThrow(NotFoundException);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("checks visibility again in the transaction and fails closed on partial uploads", async () => {
    const { service, db } = setupPost();
    db.post.findFirst.mockResolvedValueOnce({ id: "p" }).mockResolvedValueOnce(null);
    await expect(service.addComment(author, "p", "", undefined, [upload])).rejects.toThrow(NotFoundException);
    expect(db.comment.create).not.toHaveBeenCalled();
    db.storedFile.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.addComment(author, "p", "", undefined, [upload])).rejects.toThrow("Chưa lưu đủ tệp");
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("publishes file-only messages and records identifiers without message content", async () => {
    const { service, db } = setupPost();
    const { id } = await service.addComment(author, "p", "", undefined, [upload]);
    expect(db.comment.create.mock.calls[0][0].data).toEqual({ id, authorId: "account", postId: "p", body: "", bodyHtml: null });
    const file = db.storedFile.create.mock.calls[0][0].data;
    expect(file).toMatchObject({ ownerId: id, ownerType: "Comment", purpose: "post_comment_attachment", status: "pending" });
    expect(db.auditLog.create.mock.calls[0][0].data.afterValue).toEqual({ commentId: id, fileIds: [file.id] });
  });
});
