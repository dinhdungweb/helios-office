import { Controller, Get, Header, NotFoundException, Param, Query, StreamableFile, UseGuards } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RequestAttachmentPolicy } from "./request-attachment.policy";

const fileLimit = 10 * 1024 * 1024;

function sourceFiles(accountId: string): Prisma.StoredFileWhereInput {
  return { uploadedById: accountId, ownerType: "Request", purpose: "request_attachment", status: "ready", size: { gt: 0, lte: fileLimit } };
}

@Controller("requests/cloud-files")
@UseGuards(JwtAuthGuard)
export class RequestCloudFilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: RequestAttachmentPolicy,
    private readonly storage: ObjectStorageService
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser, @Query("q") q?: string) {
    if (!user.account?.employeeId) return [];
    const query = typeof q === "string" ? q.trim().slice(0, 120) : "";
    const files = await this.prisma.storedFile.findMany({
      where: { ...sourceFiles(user.account.id), ...(query ? { fileName: { contains: query, mode: "insensitive" } } : {}) },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 50
    });
    const visible = await Promise.all(files.map((file) => this.policy.canRead(user, file)));
    return files.filter((_, index) => visible[index]).map(({ id, fileName, size, mimeType }) => ({ id, fileName, size, mimeType }));
  }

  @Get(":id/content")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async content(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    if (!user.account?.employeeId) throw new NotFoundException("Không tìm thấy tệp.");
    const file = await this.prisma.storedFile.findFirst({ where: { ...sourceFiles(user.account.id), id } });
    if (!file || !(await this.policy.canRead(user, file))) throw new NotFoundException("Không tìm thấy tệp.");
    const content = await this.storage.get(file.objectKey);
    return new StreamableFile(content, { type: "application/octet-stream", disposition: "attachment", length: content.length });
  }
}
