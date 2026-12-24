import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Readable } from "node:stream";
import PizZip from "pizzip";
import { validateScan, SCAN_LIMIT } from "../../common/files/contract-scan";
import { allowedMimeTypes, maxBytes } from "../../common/files/file-purposes";
import { FilesService } from "../../common/files/files.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ContractScansController } from "./contract-scans.controller";
import { ContractScanFilePolicy } from "./contract-scan-file.policy";
import { CONTRACT_VIEW_KEYS, ContractsService } from "./contracts.service";

const user = { account: { id: "manager", employeeId: "actor", adminRole: "user" } } as AuthenticatedUser;
const bytes = Buffer.from("%PDF-1.4\n%%EOF");
const upload = (originalname = "scan.pdf", mimetype = "application/pdf", buffer = bytes) =>
  ({ originalname, mimetype, size: buffer.length, buffer }) as Express.Multer.File;
const old = {
  id: "f",
  purpose: "contract_scan",
  ownerType: "Contract",
  ownerId: "c",
  status: "ready",
  fileName: "hợp đồng.pdf",
  size: bytes.length,
  mimeType: "application/pdf",
  bucket: "test",
  objectKey: "old",
};
function fixture() {
  const access = {
    requireManage: jest.fn().mockResolvedValue(undefined),
    fileAccess: jest.fn().mockResolvedValue({ read: true }),
  };
  const storedFile = {
    findFirst: jest.fn().mockResolvedValue(old),
    findMany: jest.fn().mockResolvedValue([old]),
    findUnique: jest.fn().mockResolvedValue(old),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    create: jest.fn().mockResolvedValue({ id: "stage" }),
    delete: jest.fn(),
  };
  const auditLog = { create: jest.fn() };
  const db = { storedFile, auditLog, $transaction: jest.fn((fn) => fn({ storedFile, auditLog })) };
  const storage = {
    bucket: "test",
    put: jest.fn().mockResolvedValue({ etag: "new" }),
    get: jest.fn().mockResolvedValue(bytes),
    delete: jest.fn(),
  };
  const controller = new ContractScansController(access as never, db as never, storage as never);
  const files = new FilesService(db as never, storage as never, { get: () => undefined } as never);
  return { access, storedFile, storage, controller, auditLog, db, files };
}

describe("CT-12 signed scans", () => {
  it("restricts only scans and normalizes Vietnamese multipart names", () => {
    const limits = { document: 25, image: 10 };
    expect(maxBytes("contract_scan", limits)).toBe(SCAN_LIMIT);
    expect(maxBytes("employee_document", limits)).toBe(25 * 1024 * 1024);
    expect(allowedMimeTypes("employee_document")).toContain("application/msword");
    expect(allowedMimeTypes("contract_scan")).not.toContain("application/msword");
    const f = upload(Buffer.from("Bản ký.pdf").toString("latin1"));
    validateScan(f);
    expect(f.originalname).toBe("Bản ký.pdf");
  });
  it.each([
    upload("a.doc", "application/msword"),
    upload("../x.pdf"),
    upload("a.png", "image/png"),
    upload("a.pdf", "application/pdf", Buffer.from("html")),
    upload("a.pdf", "application/pdf", Buffer.alloc(0)),
    upload("a.pdf", "application/pdf", Buffer.alloc(SCAN_LIMIT + 1)),
  ])("rejects invalid bytes or names before storage", async (f) => {
    const { files, storedFile } = fixture();
    await expect(files.uploadDirect(user, "contract_scan", "c", f)).rejects.toBeInstanceOf(BadRequestException);
    expect(storedFile.create).not.toHaveBeenCalled();
  });
  it("does not allow an unchecked presigned upload", async () => {
    const { files } = fixture();
    await expect(files.presignUpload(user, { ...old, purpose: "contract_scan" })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
  it.each(["manager", "viewer", "self", "outside", "none"])("uses per-contract access for %s", async (role) => {
    const db = {
      contract: { findUnique: async () => ({ employeeId: "emp", employee: { id: "emp", departmentId: "qa" } }) },
    };
    const scope = {
      grantsFor: async (_id: string, keys: string[]) =>
        role === "manager" || role === "outside" || (role === "viewer" && keys === CONTRACT_VIEW_KEYS) ? ["yes"] : [],
      resolve: async () => ({
        level: "department",
        employeeIds: [],
        departmentIds: [role === "outside" ? "other" : "qa"],
      }),
    };
    const service = new ContractsService(db as never, scope as never, {} as never, {} as never, {} as never);
    const actor = { account: { ...user.account, employeeId: role === "self" ? "emp" : "actor" } } as AuthenticatedUser;
    const policy = new ContractScanFilePolicy({} as never, service);
    expect(await policy.canRead(actor, old as never)).toBe(["manager", "viewer", "self"].includes(role));
    expect(await policy.canUpload(actor, old)).toBe(role === "manager");
    expect(await policy.canDelete(actor, old as never)).toBe(role === "manager");
  });
  it("does not look up a file across contracts, salary documents or deleted rows", async () => {
    const { access, controller, storedFile, storage } = fixture();
    access.requireManage.mockRejectedValueOnce(new ForbiddenException());
    await expect(controller.replace(user, "c", "f", upload())).rejects.toBeInstanceOf(ForbiddenException);
    expect(storedFile.findFirst).not.toHaveBeenCalled();
    storedFile.findFirst.mockResolvedValue(null);
    await expect(controller.rename(user, "other", "f", { name: "new" })).rejects.toBeInstanceOf(NotFoundException);
    expect(storedFile.findFirst).toHaveBeenCalledWith({
      where: { id: "f", ownerType: "Contract", ownerId: "other", purpose: "contract_scan", status: "ready" },
    });
    access.fileAccess.mockResolvedValue({ read: false });
    await expect(controller.download(user, "c", "f")).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.get).not.toHaveBeenCalled();
  });
  it("retains extension and owner on rename, and audits the new name", async () => {
    const { controller, storedFile, auditLog } = fixture();
    await expect(controller.rename(user, "c", "f", { name: "  Bản ký  " })).resolves.toEqual({
      id: "f",
      fileName: "Bản ký.pdf",
    });
    expect(storedFile.updateMany.mock.calls[0][0].data).toEqual({ fileName: "Bản ký.pdf" });
    expect(auditLog.create.mock.calls[0][0].data).toMatchObject({
      entityId: "c",
      actorAccountId: "manager",
      action: "contract.file.rename",
    });
    await expect(controller.rename(user, "c", "f", { name: "   " })).rejects.toBeInstanceOf(BadRequestException);
  });
  it("leaves old data intact after storage failure and rejects a concurrent change", async () => {
    const { controller, storage, storedFile, db, auditLog } = fixture();
    storage.put.mockRejectedValueOnce(new Error("offline"));
    await expect(controller.replace(user, "c", "f", upload())).rejects.toThrow("offline");
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(storage.delete).not.toHaveBeenCalled();
    storedFile.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(controller.replace(user, "c", "f", upload())).rejects.toBeInstanceOf(ConflictException);
    expect(auditLog.create).not.toHaveBeenCalled();
  });
  it("never marks a replacement deleted when deletion raced it", async () => {
    const { files, storedFile } = fixture();
    files.registerPolicy(
      new ContractScanFilePolicy(files, { fileAccess: async () => ({ read: true, manage: true }) } as never),
    );
    storedFile.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(files.remove(user, "f")).rejects.toBeInstanceOf(ConflictException);
    expect(storedFile.updateMany.mock.calls[0][0].where).toEqual({ id: "f", status: "ready", objectKey: "old" });
  });
  it("replaces the bytes under the same file id and leaves only an unowned pending cleanup row", async () => {
    const { controller, storedFile, auditLog } = fixture();
    expect(await controller.replace(user, "c", "f", upload())).toEqual({ id: "f", fileName: "scan.pdf" });
    expect(storedFile.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: "f", objectKey: "old" },
      data: { uploadedById: "manager", checksum: "new" },
    });
    const retired = storedFile.create.mock.calls[1][0].data;
    expect(retired.objectKey).toBe("old");
    expect(retired.ownerId).toBeUndefined();
    expect(retired.uploadedById).toBeUndefined();
    expect(auditLog.create).toHaveBeenCalledTimes(1);
  });
  it("rejects mixed-access sets before reading any bytes and keeps both duplicate names in ZIP", async () => {
    const { controller, storedFile, storage } = fixture();
    await expect(controller.download(user, "c", "f,private")).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.get).not.toHaveBeenCalled();
    storedFile.findMany.mockResolvedValue([old, { ...old, id: "g" }]);
    const file = await controller.download(user, "c", "f,g");
    const zip = new PizZip(Buffer.concat(await (file.getStream() as Readable).toArray()));
    expect(Object.keys(zip.files)).toHaveLength(2);
    for (const entry of Object.values(zip.files)) expect(entry.asNodeBuffer()).toEqual(bytes);
  });
});
