import { NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RequestCloudFilesController } from "./request-cloud-files.controller";

jest.mock("../auth/jwt-auth.guard", () => ({ JwtAuthGuard: class JwtAuthGuard {} }));

describe("Request cloud files", () => {
  it("checks the source policy again before returning bytes and never exposes storage keys", async () => {
    const file = { id: "doc", fileName: "giay.pdf", size: 5, mimeType: "application/pdf", objectKey: "hidden-key" };
    const prisma = { storedFile: { findMany: jest.fn().mockResolvedValue([file]), findFirst: jest.fn().mockResolvedValue(file) } };
    const storage = { get: jest.fn().mockResolvedValue(Buffer.from("bytes")) };
    const policy = { canRead: jest.fn().mockResolvedValue(true) };
    const controller = new RequestCloudFilesController(prisma as never, policy as never, storage as never);
    const user = { account: { id: "account", employeeId: "staff" } } as AuthenticatedUser;
    const files = await controller.list(user, "giay");
    expect(files).toEqual([{ id: "doc", fileName: "giay.pdf", size: 5, mimeType: "application/pdf" }]);
    expect(prisma.storedFile.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ uploadedById: "account" }) }));
    policy.canRead.mockResolvedValueOnce(false);
    await expect(controller.content(user, "doc")).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.get).not.toHaveBeenCalled();
    await expect(controller.content(user, "doc")).resolves.toBeDefined();
    expect(storage.get).toHaveBeenCalledWith("hidden-key");
  });
});
