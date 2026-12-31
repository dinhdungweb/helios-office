import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { StoredFile } from "@prisma/client";
import type { FileAccessPolicy } from "../../common/files/file-access-policy";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ContractCommentPolicies } from "./contract-comment.policies";
import { ContractsService } from "./contracts.service";

const user = { account: { id: "account", employeeId: "employee", displayName: "QA" } } as AuthenticatedUser;
const upload = { originalname: "ảnh.png", mimetype: "image/png", size: 3, buffer: Buffer.from("png") } as Express.Multer.File;

function setupDiscussion() {
  const create = jest.fn(async ({ data }) => ({ id: data.id }));
  const storedFile = {
    create: jest.fn(), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    findMany: jest.fn().mockResolvedValue([])
  };
  const tx = {
    $queryRaw: jest.fn(), contractComment: { create }, contractAppendixComment: { create },
    storedFile, auditLog: { create: jest.fn() }
  };
  const db = {
    ...tx, $transaction: jest.fn(fn => fn(tx)),
    contractAppendix: { findUnique: jest.fn().mockResolvedValue({ contractId: "parent" }) }
  };
  const storage = { bucket: "qa", put: jest.fn().mockResolvedValue({ etag: "tag" }) };
  const service = new ContractsService(db as never, {} as never, { contextFields: () => ({}) } as never,
    {} as never, {} as never, undefined, storage as never);
  const load = jest.fn().mockResolvedValue({ employeeId: "employee" });
  Object.assign(service, { load });
  return { service, load, create, storedFile, storage, tx };
}

describe("CT-02 / CT-07 discussions", () => {
  it.each([false, true])("preserves the parent, publishes only comment files and strips unsafe markup (appendix %s)", async appendix => {
    const { service, load, create, storedFile, tx } = setupDiscussion();
    const args: Parameters<ContractsService["addComment"]> = [user, appendix ? "child" : "parent", "", "<b>QA</b><script>bad()</script>", [upload]];
    const saved = await (appendix ? service.addAppendixComment(...args) : service.addComment(...args));
    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenLastCalledWith(user, "parent", "view");
    expect(create.mock.calls[0][0].data).toMatchObject({
      [appendix ? "appendixId" : "contractId"]: appendix ? "child" : "parent", body: "QA", bodyHtml: "<b>QA</b>"
    });
    const file = storedFile.create.mock.calls[0][0].data;
    expect(file).toMatchObject({
      ownerId: saved.id, ownerType: appendix ? "ContractAppendixComment" : "ContractComment",
      purpose: appendix ? "appendix_comment_attachment" : "contract_comment_attachment", status: "pending"
    });
    expect(storedFile.updateMany.mock.calls[0][0]).toMatchObject({
      where: { ownerId: saved.id, purpose: file.purpose, status: "pending" }, data: { status: "ready", uploadedById: "account" }
    });
    expect(tx.auditLog.create.mock.calls[0][0].data.afterValue).toEqual({ commentId: saved.id, fileIds: [file.id] });
  });

  it("checks the 4,000-character limit on text after sanitizing, before uploading", async () => {
    const { service, storage } = setupDiscussion();
    await expect(service.addComment(user, "parent", "", "<b>" + "x".repeat(4001) + "</b>", [upload])).rejects.toThrow(BadRequestException);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it("never publishes an appendix upload when access is revoked", async () => {
    const { service, load, storedFile, create } = setupDiscussion();
    load.mockResolvedValueOnce({ employeeId: "employee" }).mockRejectedValueOnce(new NotFoundException());
    await expect(service.addAppendixComment(user, "child", "", undefined, [upload])).rejects.toThrow(NotFoundException);
    expect(create).not.toHaveBeenCalled();
    expect(storedFile.updateMany).not.toHaveBeenCalled();
  });

  it("resolves the actual owner for downloads and refuses incorrect types and generic writes", async () => {
    const policies = new Map<string, FileAccessPolicy>();
    const db = {
      contractComment: { findUnique: jest.fn().mockResolvedValue({ contractId: "parent" }) },
      contractAppendixComment: { findUnique: jest.fn().mockResolvedValue({ appendixId: "child" }) }
    };
    const files = { registerPolicy: (p: FileAccessPolicy) => policies.set(p.purpose, p) };
    const contracts = { fileAccess: jest.fn().mockResolvedValueOnce({ read: true }).mockResolvedValueOnce({ read: false }) };
    new ContractCommentPolicies(db as never, files as never, contracts as never).onModuleInit();
    for (const [purpose, type, target, allowed] of [
      ["contract_comment_attachment", "ContractComment", "parent", true],
      ["appendix_comment_attachment", "ContractAppendixComment", "appendix:child", false]
    ] as const) {
      const policy = policies.get(purpose)!;
      const file = { purpose, ownerType: type, ownerId: "comment" } as StoredFile;
      expect(await policy.canRead(user, { ...file, ownerType: "RequestComment" })).toBe(false);
      expect(await policy.canRead(user, file)).toBe(allowed);
      expect(contracts.fileAccess).toHaveBeenLastCalledWith(user, target);
      expect(await policy.canUpload(user, { ownerId: "comment", ownerType: type })).toBe(false);
      expect(await policy.canDelete(user, file)).toBe(false);
    }
  });
});
