import { Injectable, type OnModuleInit } from "@nestjs/common";
import type { Request, StoredFile } from "@prisma/client";
import type { FileAccessPolicy, FileOwner } from "../../common/files/file-access-policy";
import { FilesService } from "../../common/files/files.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { requestCreationScope } from "./request-creation-scope";
import { awaitingFirstReview, isCalendarRequest } from "../approvals/engine/attendance-revision";

@Injectable()
export class RequestAttachmentPolicy implements FileAccessPolicy, OnModuleInit {
  readonly purpose = "request_attachment";

  constructor(private readonly prisma: PrismaService, private readonly files: FilesService, private readonly dataScope: DataScopeService) {}

  onModuleInit() {
    this.files.registerPolicy(this);
  }

  async canUpload(user: AuthenticatedUser, owner: FileOwner) {
    const employeeId = user.account?.employeeId;
    if (!employeeId || owner.ownerType !== "Request") return false;
    const request = await this.prisma.request.findUnique({
      where: { id: owner.ownerId },
      select: {
        id: true, requesterId: true, status: true, type: true, round: true,
        steps: { select: { round: true, status: true, assignees: { select: { status: true } } } }
      }
    });
    if (!request) return false;
    if (request.status === "pending") {
      return request.requesterId === employeeId && isCalendarRequest(request.type) && awaitingFirstReview(request, request.steps);
    }
    if (request.status !== "draft" && request.status !== "returned") return false;
    if (request.requesterId === employeeId) return true;
    return request.status === "draft" && this.isScopedCreator(user, request.id);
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
    if (request.status === "draft") return this.isScopedCreator(user, request.id);
    const [assigned, following] = await Promise.all([
      this.prisma.approvalAssignee.count({ where: { employeeId, step: { requestId: request.id } } }),
      this.prisma.requestFollower.count({ where: { employeeId, requestId: request.id } })
    ]);
    return assigned > 0 || following > 0 || this.isScopedCreator(user, request.id);
  }

  private async isScopedCreator(user: AuthenticatedUser, requestId: string) {
    const scope = await requestCreationScope(this.prisma, this.dataScope, user);
    if (!scope) return false;
    return Boolean(await this.prisma.request.findFirst({
      where: {
        id: requestId,
        requester: this.dataScope.employeeWhere(scope),
        actions: { some: { action: "create", actorId: user.account!.employeeId! } }
      },
      select: { id: true }
    }));
  }
}
