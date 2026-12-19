import { BadRequestException } from "@nestjs/common";
import type { StoredFile } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { FileAccessPolicy } from "../../common/files/file-access-policy";
import { RECORD_FILE_PURPOSES, type RecordFilePurpose } from "../../common/files/employee-record-upload";
import { FilesController } from "../../common/files/files.controller";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeRecordFilePolicies } from "./employee-record-file.policy";
import { validateEmployeeAvatar } from "./employee-record-files";

const user = { account: { id: "editor" } } as AuthenticatedUser;
const owner = { ownerId: "employee", ownerType: "Employee" };
const file = (purpose: RecordFilePurpose) => ({ ...owner, id: randomUUID(), status: "ready", purpose }) as StoredFile;

function policySetup() {
  const rights = { canManage: true, canView: true, canManageSensitive: false, canViewSensitive: false };
  const access = jest.fn(async () => rights);
  const policies = new Map<string, FileAccessPolicy>();
  const files = { registerPolicy: (policy: FileAccessPolicy) => policies.set(policy.purpose, policy) };
  const model = () => ({ findFirst: jest.fn().mockResolvedValue(null) });
  const db = { employee: model(), employeeIdentityDocument: model(), employeeRelative: model(), employeeQualification: model() };
  new EmployeeRecordFilePolicies(files as never, { access } as never, db as never).onModuleInit();
  return { policy: (purpose: RecordFilePurpose) => policies.get(purpose)!, db, access, rights };
}

describe("HR-04 scoped file policies", () => {
  it("requires sensitive access for pictures and checks the current row before returning a URL", async () => {
    const { policy, db, access, rights } = policySetup();
    const image = file("employee_record_image");
    const pictures = policy("employee_record_image");
    expect(await pictures.canUpload(user, owner)).toBe(false);
    expect(await pictures.canRead(user, image)).toBe(false);
    expect(db.employeeIdentityDocument.findFirst).not.toHaveBeenCalled();
    rights.canManageSensitive = true;
    rights.canViewSensitive = true;
    expect(await pictures.canUpload(user, owner)).toBe(true);
    db.employeeRelative.findFirst.mockResolvedValueOnce({ id: "relative" });
    expect(await pictures.canRead(user, image)).toBe(true);
    expect(access).toHaveBeenCalledWith(user, owner.ownerId);
    const where = { employeeId: owner.ownerId, OR: [{ frontFileId: image.id }, { backFileId: image.id }] };
    for (const model of [db.employeeIdentityDocument, db.employeeRelative]) {
      expect(model.findFirst).toHaveBeenCalledWith({ where, select: { id: true } });
    }
    expect(await pictures.canRead(user, image)).toBe(false);
    db.employeeIdentityDocument.findFirst.mockResolvedValueOnce({ id: "passport" });
    expect(await pictures.canRead(user, image)).toBe(true);
    expect(await pictures.canDelete(user, image)).toBe(false);
  });

  it("only opens a current avatar or certificate inside the profile scope", async () => {
    const { policy, db, rights } = policySetup();
    const avatar = file("employee_avatar");
    const certificate = file("employee_certificate");
    const avatars = policy("employee_avatar");
    const certificates = policy("employee_certificate");
    expect(await avatars.canUpload(user, owner)).toBe(true);
    expect(await certificates.canUpload(user, owner)).toBe(true);
    expect(await avatars.canRead(user, certificate)).toBe(false);
    rights.canView = false;
    expect(await avatars.canRead(user, avatar)).toBe(false);
    expect(db.employee.findFirst).not.toHaveBeenCalled();
    rights.canView = true;
    db.employee.findFirst.mockResolvedValueOnce({ id: owner.ownerId });
    expect(await avatars.canRead(user, avatar)).toBe(true);
    expect(db.employee.findFirst).toHaveBeenCalledWith({
      where: { id: owner.ownerId, avatarUrl: "/api/files/" + avatar.id }, select: { id: true }
    });
    expect(await avatars.canRead(user, avatar)).toBe(false);
    db.employeeQualification.findFirst.mockResolvedValueOnce({ id: "q" });
    expect(await certificates.canRead(user, certificate)).toBe(true);
    expect(db.employeeQualification.findFirst).toHaveBeenCalledWith({
      where: { employeeId: owner.ownerId, attachmentFileId: certificate.id }, select: { id: true }
    });
    expect(await certificates.canRead(user, certificate)).toBe(false);
  });

  it("validates a new avatar's exact owner, uploader and purpose, while preserving external legacy URLs", async () => {
    const count = jest.fn().mockResolvedValueOnce(1).mockResolvedValue(0);
    const db = { storedFile: { count } } as never;
    const id = randomUUID();
    await validateEmployeeAvatar(db, user, "employee", "https://cdn.example.invalid/photo.jpg");
    await validateEmployeeAvatar(db, user, "employee", null);
    expect(count).not.toHaveBeenCalled();
    await validateEmployeeAvatar(db, user, "employee", "/api/files/" + id);
    expect(count).toHaveBeenCalledWith({ where: {
      ...owner, status: "ready", purpose: "employee_avatar", uploadedById: "editor", id: { in: [id] }
    } });
    for (const path of ["/api/files/" + id, "/api/files/invalid", "/api/files/" + id + "?other=1", "javascript:alert(1)"]) {
      await expect(validateEmployeeAvatar(db, user, "other", path)).rejects.toThrow(BadRequestException);
    }
  });
});

describe("HR-04 file uploads", () => {
  it.each(RECORD_FILE_PURPOSES)("blocks unchecked presigned uploads of %s and faked JPEG bytes", purpose => {
    const mock = { uploadDirect: jest.fn(), presignUpload: jest.fn() };
    const controller = new FilesController(mock as never);
    const body = { ownerId: owner.ownerId, purpose, mimeType: "image/jpeg", size: 18, fileName: "QA.jpg" };
    expect(() => controller.presign(user, body)).toThrow(BadRequestException);
    const input = { originalname: "QA.jpg", size: 18, buffer: Buffer.from("<html>fake</html>"), mimetype: "image/jpeg" };
    expect(() => controller.upload(user, body, input as never)).toThrow(BadRequestException);
    expect(mock.uploadDirect).not.toHaveBeenCalled();
    expect(mock.presignUpload).not.toHaveBeenCalled();
  });

  it("passes a direct image with Vietnamese multipart filename through the file service exactly once", () => {
    const uploadDirect = jest.fn();
    const controller = new FilesController({ uploadDirect } as never);
    const name = "Ảnh căn cước.jpg";
    const input = {
      originalname: Buffer.from(name).toString("latin1"), size: 5,
      buffer: Buffer.from([255, 216, 255, 255, 217]), mimetype: "image/jpeg"
    };
    controller.upload(user, { ownerId: "employee", purpose: "employee_record_image" }, input as never);
    expect(uploadDirect).toHaveBeenCalledWith(user, "employee_record_image", "employee", { ...input, originalname: name });
  });
});
