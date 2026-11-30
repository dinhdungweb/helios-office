import { Injectable, type OnModuleInit } from "@nestjs/common";
import type { Request, StoredFile } from "@prisma/client";
import type { FileAccessPolicy, FileOwner } from "../../common/files/file-access-policy";
import { FilesService } from "../../common/files/files.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";

@Injectable()
export class RequestAttachmentPolicy implements FileAccessPolicy, OnModuleInit {
  readonly purpose = "request_attachment";

  constructor(private readonly prisma: PrismaService, private readonly files: FilesService) {}

  onModuleInit() {
    this.files.registerPolicy(this);
  }

  async canUpload(user: AuthenticatedUser, owner: FileOwner) {
    const employeeId = user.account?.employeeId;
    if (!employeeId || owner.ownerType !== "Request") return false;
    return Boolean(await this.prisma.request.findFirst({
      where: { id: owner.ownerId, requesterId: employeeId, status: { in: ["draft", "returned"] } },
      select: { id: true }
    }));
  }

  async canRead(user: AuthenticatedUser, file: StoredFile) {
    if (file.ownerType !== "Request" || !file.ownerId) return false;
    const request = await this.prisma.request.findUnique({ where: { id: file.ownerId } });
    return request ? this.canReadRequest(user, request) : false;
  }

  async canDelete() {
    return false;
  }

  async list(user: AuthenticatedUser, request: Request) {
    if (!(await this.canReadRequest(user, request))) return [];
    return this.prisma.storedFile.findMany({
      where: { ownerType: "Request", ownerId: request.id, purpose: this.purpose, status: "ready" },
      select: { id: true, fileName: true, size: true },
      orderBy: { createdAt: "asc" }
    });
  }

  upload(user: AuthenticatedUser, id: string, file: Express.Multer.File) {
    return this.files.uploadDirect(user, this.purpose, id, file);
  }

  private async canReadRequest(user: AuthenticatedUser, request: Request) {
    const employeeId = user.account?.employeeId;
    if (!employeeId) return false;
    if (employeeId === request.requesterId) return true;
    if (request.status === "draft") return false;
    const [assigned, following] = await Promise.all([
      this.prisma.approvalAssignee.count({ where: { employeeId, step: { requestId: request.id } } }),
      this.prisma.requestFollower.count({ where: { employeeId, requestId: request.id } })
    ]);
    return assigned > 0 || following > 0;
  }
}
