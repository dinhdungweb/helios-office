import type { StoredFile } from "@prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RequestAttachmentPolicy } from "./request-attachment.policy";

const viewer = (employeeId: string | null) => ({ account: { employeeId } }) as AuthenticatedUser;
const attachment = { ownerType: "Request", ownerId: "req-1" } as StoredFile;

function setup(status = "pending") {
  const prisma = {
    adminSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    request: { findUnique: jest.fn().mockResolvedValue({ id: "req-1", requesterId: "owner", status }) },
    approvalAssignee: { count: jest.fn(async ({ where }) => Number(where.employeeId === "approver")) },
    requestFollower: { count: jest.fn(async ({ where }) => Number(where.employeeId === "follower")) }
  };
  const files = { registerPolicy: jest.fn(), uploadDirect: jest.fn() };
  const scope = { grantsFor: jest.fn().mockResolvedValue([]) };
  return { policy: new RequestAttachmentPolicy(prisma as never, files as never, scope as never), files };
}

describe("Quyền tải file đính kèm đơn", () => {
  it.each(["owner", "approver", "follower"])("cho phép %s tải file", async (employeeId) => {
    await expect(setup().policy.canRead(viewer(employeeId), attachment)).resolves.toBe(true);
  });

  it.each(["outsider", null])("từ chối người ngoài (%s)", async (employeeId) => {
    await expect(setup().policy.canRead(viewer(employeeId), attachment)).resolves.toBe(false);
  });

  it("bảo vệ file đơn nháp và file không thuộc đơn", async () => {
    const { policy } = setup("draft");
    await expect(policy.canRead(viewer("follower"), attachment)).resolves.toBe(false);
    await expect(policy.canRead(viewer("owner"), attachment)).resolves.toBe(true);
    await expect(policy.canRead(viewer("owner"), { ...attachment, ownerType: "Employee" })).resolves.toBe(false);
  });

  it("đăng ký chính sách và sử dụng file service với chủ sở hữu là đơn", () => {
    const { policy, files } = setup();
    const user = viewer("owner");
    const file = { size: 3 } as Express.Multer.File;
    policy.onModuleInit();
    policy.upload(user, "req-1", file);
    expect(files.registerPolicy).toHaveBeenCalledWith(policy);
    expect(files.uploadDirect).toHaveBeenCalledWith(user, "request_attachment", "req-1", file);
  });
});
