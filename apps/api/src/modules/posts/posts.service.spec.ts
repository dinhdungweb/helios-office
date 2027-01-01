import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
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
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    findMany: jest.fn().mockResolvedValue([{ id: "c", body: "<b>old</b>", bodyHtml: null, authorId: "account", createdAt: new Date() }])
  };
  const adminSetting = { findUnique: jest.fn().mockResolvedValue(null) };
  const tx = { storedFile, post, comment, adminSetting, auditLog: { create: jest.fn() } };
  const db = { ...tx, $transaction: jest.fn(fn => fn(tx)), userAccount: { findMany: async () => [{ id: "account", displayName: "QA" }] } };
  const storage = { bucket: "qa", put: jest.fn().mockResolvedValue({ etag: "tag" }) };
  const files = { registerPolicy: jest.fn() };
  const service = new PostsService(db as never, { contextFields: () => ({}) } as never, storage as never, files as never);
  service.onModuleInit();
  return { service, tx, db, storage, policy: files.registerPolicy.mock.calls[0][0] as FileAccessPolicy };
}

describe("WP-01 / WP-06 company discussion", () => {
  const published = { scope: "company", publishedAt: { lte: expect.any(Date) } };
  const live = { deletedAt: null, OR: [{ parentId: null }, { parent: { parentId: null, deletedAt: null } }] };

  it("applies the same audience to feed, comments and file reads", async () => {
    const { service, db, policy } = setupPost();
    await service.findFeed(author);
    expect(db.post.findMany.mock.calls[0][0].where).toEqual(published);
    const rows = await service.comments(author, "p");
    expect(db.post.findFirst.mock.calls[0][0].where).toEqual({ id: "p", ...published });
    expect(db.comment.findMany.mock.calls[0][0].where).toEqual({ postId: "p", post: published, ...live });
    expect(rows[0]).toMatchObject({ author: { fullName: "QA" }, body: "<b>old</b>", bodyHtml: null });
    const file = { ownerType: "Comment", ownerId: "c", purpose: "post_comment_attachment" } as StoredFile;
    expect(await policy.canRead(author, file)).toBe(false);
    expect(db.comment.findFirst.mock.calls[0][0].where).toEqual({ id: "c", post: published, ...live });
    expect(db.post.findMany.mock.calls[0][0].select._count.select.comments.where).toEqual(live);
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

  const own = { id: "c", postId: "p", authorId: "account", createdAt: new Date(), updatedAt: new Date() };

  it("returns the sanitized row and committed version without reloading the thread", async () => {
    const { service, db } = setupPost();
    db.comment.findFirst.mockResolvedValue(own);
    const result = await service.editComment(author, "c", {
      bodyHtml: "<b>hello</b><script>bad()</script>", updatedAt: own.updatedAt.toISOString()
    });
    const { data } = db.comment.updateMany.mock.calls[0][0];
    expect(result).toEqual({
      id: "c", postId: "p", body: "hello", bodyHtml: "<b>hello</b>",
      editedAt: data.editedAt, updatedAt: data.updatedAt, attachments: []
    });
    expect(data.updatedAt.getTime()).toBeGreaterThan(own.updatedAt.getTime());
    expect(db.comment.findMany).not.toHaveBeenCalled();
    expect(db.storedFile.findMany).toHaveBeenCalledTimes(1);
  });

  it("returns only ready attachments after replacement, without leaking the storage key", async () => {
    const { service, db } = setupPost();
    db.comment.findFirst.mockResolvedValue(own);
    const file = { id: "new", fileName: "qa.pdf", size: 4 };
    db.storedFile.findMany.mockResolvedValueOnce([{ id: "old", size: 1 }])
      .mockResolvedValueOnce([{ ownerId: "c", ...file }]);
    const result = await service.editComment(author, "c", { removeFileIds: ["old"] }, [upload]);
    expect(result).toMatchObject({ body: "", bodyHtml: null, attachments: [file] });
    expect(db.storedFile.findMany.mock.calls[1][0]).toMatchObject({
      where: { ownerId: { in: ["c"] }, ownerType: "Comment", purpose: "post_comment_attachment", status: "ready" }
    });
    expect(db.storedFile.findMany.mock.calls[1][0].select).toEqual({ id: true, fileName: true, size: true, ownerId: true });
  });

  it("expires at 24 hours from creation, not the last edit, and still accepts replies", async () => {
    const { service, db, storage } = setupPost();
    const clock = jest.spyOn(Date, "now").mockReturnValue(own.createdAt.getTime() + 86400000 - 1);
    try {
      const edited = { ...own, updatedAt: new Date(Date.now()), editedAt: new Date(Date.now()) };
      db.comment.findMany.mockResolvedValue([edited]);
      db.comment.findFirst.mockResolvedValue(edited);
      expect((await service.comments(author, "p"))[0]).toMatchObject({
        canEdit: true, canDelete: true, editableUntil: new Date(own.createdAt.getTime() + 86400000)
      });
      clock.mockReturnValue(own.createdAt.getTime() + 86400000);
      expect((await service.comments(author, "p"))[0]).toMatchObject({ canEdit: false, canDelete: false });
      await expect(service.editComment(author, "c", {}, [upload])).rejects.toThrow(ForbiddenException);
      await expect(service.deleteComment(author, "c")).rejects.toThrow(ForbiddenException);
      expect(storage.put).not.toHaveBeenCalled();
      expect(db.comment.updateMany).not.toHaveBeenCalled();
      await expect(service.addComment(author, "p", "reply", undefined, [], "c")).resolves.toHaveProperty("id");
    } finally {
      clock.mockRestore();
    }
  });

  it("reads the shared time limit again after the upload and before writing", async () => {
    const { service, db } = setupPost();
    db.comment.findFirst.mockResolvedValue({ ...own, createdAt: new Date(Date.now() - 3 * 3600000) });
    db.adminSetting.findUnique.mockResolvedValueOnce(null).mockResolvedValue({ payload: { commentEditLimitHours: 2 } });
    await expect(service.editComment(author, "c", {}, [upload])).rejects.toThrow(ForbiddenException);
    expect(db.comment.updateMany).not.toHaveBeenCalled();
    expect(db.storedFile.updateMany).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("allows a zero limit only when explicitly set by the system", async () => {
    const { service, db } = setupPost();
    const old = { ...own, createdAt: new Date(0) };
    db.comment.findFirst.mockResolvedValue(old);
    db.comment.findMany.mockResolvedValue([old]);
    db.adminSetting.findUnique.mockResolvedValueOnce({ payload: { commentEditLimitHours: -1 } })
      .mockResolvedValue({ payload: { commentEditLimitHours: 0 } });
    await expect(service.deleteComment(author, "c")).rejects.toThrow(ForbiddenException);
    expect((await service.comments(author, "p"))[0]).toMatchObject({ editableUntil: null, canEdit: true, canDelete: true });
    await expect(service.deleteComment(author, "c")).resolves.toEqual({ id: "c" });
  });

  it("checks the parent belongs to the same post and is still visible after upload", async () => {
    const { service, db, storage } = setupPost();
    const reply = () => service.addComment(author, "p", "QA", undefined, [upload], "c");
    await expect(reply()).rejects.toThrow(NotFoundException);
    expect(db.comment.findFirst.mock.calls[0][0].where).toEqual({ id: "c", postId: "p", ...live });
    expect(storage.put).not.toHaveBeenCalled();
    db.comment.findFirst.mockResolvedValueOnce(own).mockResolvedValueOnce(null);
    await expect(reply()).rejects.toThrow(NotFoundException);
    expect(db.comment.create).not.toHaveBeenCalled();
    expect(db.storedFile.updateMany).not.toHaveBeenCalled();
    db.comment.findFirst.mockResolvedValue(own);
    const { id } = await reply();
    expect(db.comment.create.mock.calls[0][0].data).toMatchObject({ id, authorId: "account", parentId: "c" });
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: "post.comment.reply", entityId: "p", afterValue: { commentId: id, parentId: "c" }
    });
  });

  it("puts a reply to a reply under the same root, even when the intermediate reply is later removed", async () => {
    const { service, db } = setupPost();
    db.comment.findFirst.mockResolvedValue({ id: "reply", parentId: "c" });
    const { id } = await service.addComment(author, "p", "hello", undefined, [], "reply");
    expect(db.comment.create.mock.calls[0][0].data).toMatchObject({ id, parentId: "c", postId: "p" });
    expect(db.auditLog.create.mock.calls[0][0].data.afterValue).toMatchObject({
      commentId: id, parentId: "c", repliedToId: "reply"
    });
  });

  it("only enables edit and delete for the author of each individual comment", async () => {
    const { service, db } = setupPost();
    db.comment.findMany.mockResolvedValue([{ ...own, authorId: "other", parentId: null },
      { ...own, id: "mine", parentId: "c", body: "sub" }]);
    const rows = await service.comments(author, "p");
    expect(rows[0]).toMatchObject({ id: "c", canEdit: false, canDelete: false });
    expect(rows[1]).toMatchObject({ parentId: "c", canEdit: true, canDelete: true });
  });

  it("rejects mutations outside the current audience or from another account before storing files", async () => {
    const { service, db, storage } = setupPost();
    await expect(service.deleteComment(author, "c")).rejects.toThrow(NotFoundException);
    expect(db.comment.findFirst.mock.calls[0][0].where).toEqual({ id: "c", ...live, post: published });
    db.comment.findFirst.mockResolvedValue({ ...own, authorId: "other" });
    await expect(service.editComment(author, "c", {}, [upload])).rejects.toThrow(ForbiddenException);
    await expect(service.deleteComment(author, "c")).rejects.toThrow(ForbiddenException);
    await expect(service.editComment({ account: null } as AuthenticatedUser, "c", {})).rejects.toThrow(ForbiddenException);
    expect(db.comment.updateMany).not.toHaveBeenCalled();
    expect(storage.put).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("sanitizes edits, preserves the original parent, replaces only selected attachments and audits ids", async () => {
    const { service, db } = setupPost();
    db.comment.findFirst.mockResolvedValue(own);
    db.storedFile.findMany.mockResolvedValue([{ id: "old", size: 3 }, { id: "keep", size: 1 }]);
    await service.editComment(author, "c", { bodyHtml: "<b>hello</b><script>bad()</script>", removeFileIds: ["old"] }, [upload]);
    const { data, where } = db.comment.updateMany.mock.calls[0][0];
    expect(where).toMatchObject({ id: own.id, postId: own.postId, authorId: own.authorId, updatedAt: own.updatedAt, ...live, post: published });
    expect(data).toMatchObject({ body: "hello", bodyHtml: "<b>hello</b>", editedAt: expect.any(Date) });
    expect(data).not.toHaveProperty("parentId");
    expect(db.storedFile.updateMany.mock.calls[0][0]).toMatchObject({
      where: { ownerId: "c", id: { in: ["old"] }, status: "ready" }, data: { ownerId: null, uploadedById: null }
    });
    expect(db.storedFile.create.mock.calls[0][0].data.ownerId).toBe("c");
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "post.comment.edit",
      afterValue: { commentId: "c", removedFileIds: ["old"], addedFileIds: [expect.any(String)] } });
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toContain("hello");
  });

  it("validates retained and new files together, and rejects an empty result or foreign file", async () => {
    const { service, db, storage } = setupPost();
    db.comment.findFirst.mockResolvedValue(own);
    db.storedFile.findMany.mockResolvedValue([{ id: "kept", size: 10485760 }]);
    await expect(service.editComment(author, "c", {}, [upload])).rejects.toThrow(BadRequestException);
    await expect(service.editComment(author, "c", { removeFileIds: ["kept"] })).rejects.toThrow(BadRequestException);
    await expect(service.editComment(author, "c", { removeFileIds: ["other"], body: "a" })).rejects.toThrow(BadRequestException);
    expect(storage.put).not.toHaveBeenCalled();
    expect(db.comment.updateMany).not.toHaveBeenCalled();
  });

  it("prevents stale writes and does not publish staged attachments on concurrent changes", async () => {
    const { service, db } = setupPost();
    db.comment.findFirst.mockResolvedValue(own);
    await expect(service.deleteComment(author, "c", "2026-12-01T00:00:00Z")).rejects.toThrow(ConflictException);
    db.comment.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.editComment(author, "c", {}, [upload])).rejects.toThrow(ConflictException);
    expect(db.storedFile.updateMany).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("blanks only the deleted row and revokes file access in the same transaction", async () => {
    const { service, db } = setupPost();
    db.comment.findFirst.mockResolvedValue(own);
    db.storedFile.findMany.mockResolvedValue([{ id: "img", size: 12 }]);
    await service.deleteComment(author, "c", own.updatedAt.toISOString());
    expect(db.comment.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: own.id, postId: own.postId, authorId: own.authorId, updatedAt: own.updatedAt, ...live },
      data: { deletedAt: expect.any(Date), body: "", bodyHtml: null }
    });
    expect(db.storedFile.updateMany.mock.calls[0][0].data).toMatchObject({ status: "pending", ownerId: null });
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "post.comment.delete", entityId: "p" });
  });
});
