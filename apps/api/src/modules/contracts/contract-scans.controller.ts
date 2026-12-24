import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiTags } from "@nestjs/swagger";
import { IsString, MaxLength } from "class-validator";
import { randomUUID } from "node:crypto";
import PizZip from "pizzip";
import { SCAN_LIMIT, scanName, validateScan } from "../../common/files/contract-scan";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ContractsService } from "./contracts.service";

class RenameScan {
  @IsString() @MaxLength(255) name: string;
}

const scans = (ownerId: string) => ({
  ownerType: "Contract",
  ownerId,
  purpose: "contract_scan",
  status: "ready" as const,
});

@ApiTags("contracts")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("contracts")
export class ContractScansController {
  constructor(
    private contracts: ContractsService,
    private prisma: PrismaService,
    private storage: ObjectStorageService,
  ) {}

  @Patch(":id/files/:fileId")
  rename(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Param("fileId") fileId: string,
    @Body() dto: RenameScan,
  ) {
    return this.change(user, id, fileId, dto.name);
  }

  @Post(":id/files/:fileId")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: SCAN_LIMIT, files: 1 } }))
  replace(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Param("fileId") fileId: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException("Chọn tệp cần tải lên.");
    return this.change(user, id, fileId, file);
  }

  private async change(user: AuthenticatedUser, id: string, fileId: string, input: string | Express.Multer.File) {
    await this.contracts.requireManage(user, id);
    const where = { ...scans(id), id: fileId };
    const old = await this.prisma.storedFile.findFirst({ where });
    if (!old) throw new NotFoundException("Không tìm thấy bản scan.");
    let fileName: string;
    let replacement:
      | { staged: { id: string }; objectKey: string; checksum: string | null; size: number; mimeType: string }
      | undefined;
    if (typeof input === "string") {
      fileName = scanName(input.trim() + old.fileName.slice(old.fileName.lastIndexOf(".")), old.mimeType);
    } else {
      validateScan(input);
      fileName = input.originalname;
      const objectKey = "contract_scan/" + randomUUID();
      // A private pending row covers network errors and aborted transactions. CORE-12
      // purges it after 24 hours. After the swap it points to the retired bytes.
      const staged = await this.prisma.storedFile.create({
        data: {
          bucket: this.storage.bucket,
          objectKey,
          purpose: "contract_scan",
          fileName,
          size: input.size,
          mimeType: input.mimetype,
        },
      });
      const { etag } = await this.storage.put(objectKey, input.buffer, input.mimetype);
      replacement = { staged, objectKey, checksum: etag, size: input.size, mimeType: input.mimetype };
    }
    return this.prisma.$transaction(async (tx) => {
      if (replacement) {
        await tx.storedFile.delete({ where: { id: replacement.staged.id, status: "pending" } });
      }
      const changed = await tx.storedFile.updateMany({
        where: { ...where, objectKey: old.objectKey, fileName: old.fileName },
        data: {
          fileName,
          ...(replacement && {
            objectKey: replacement.objectKey,
            checksum: replacement.checksum,
            size: replacement.size,
            mimeType: replacement.mimeType,
            uploadedById: user.account?.id,
            createdAt: new Date(),
          }),
        },
      });
      if (!changed.count) throw new ConflictException("Tệp đã thay đổi. Hãy tải lại trang.");
      if (replacement)
        await tx.storedFile.create({
          data: {
            bucket: old.bucket,
            fileName: old.fileName,
            objectKey: old.objectKey,
            mimeType: old.mimeType,
            size: old.size,
            purpose: "contract_scan",
          },
        });
      await tx.auditLog.create({
        data: {
          actorAccountId: user.account?.id,
          actorId: user.account?.employeeId,
          entityType: "Contract",
          entityId: id,
          action: replacement ? "contract.file.replace" : "contract.file.rename",
          beforeValue: { fileId, fileName: old.fileName, checksum: old.checksum },
          afterValue: { fileId, fileName, checksum: replacement?.checksum ?? old.checksum },
        },
      });
      return { id: fileId, fileName };
    });
  }

  @Get(":id/scans")
  async download(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Query("ids") ids: string,
    @Query("inline") inline?: string,
  ) {
    if (typeof ids !== "string" || !/^[\w-]{1,80}(,[\w-]{1,80}){0,49}$/.test(ids))
      throw new BadRequestException("Chọn từ 1 đến 50 tệp.");
    if (id.startsWith("appendix:") || !(await this.contracts.fileAccess(user, id)).read) throw new NotFoundException();
    const selected = ids.split(",");
    const rows = await this.prisma.storedFile.findMany({ where: { ...scans(id), id: { in: selected } } });
    if (rows.length !== selected.length) throw new NotFoundException();
    if (rows.reduce((sum, row) => sum + row.size, 0) > 4 * SCAN_LIMIT)
      throw new BadRequestException("Chọn tối đa 40 MB mỗi lần tải.");
    const zip = new PizZip();
    const names = new Set<string>();
    for (const row of rows) {
      const bytes = await this.storage.get(row.objectKey);
      const name = row.fileName.replace(/[\\/<>:"|?*\p{Cc}]/gu, "_").replace(/^\.+/, "_");
      if (rows.length === 1) {
        if (inline === "1")
          validateScan({ originalname: name, buffer: bytes, size: bytes.length, mimetype: row.mimeType });
        return new StreamableFile(bytes, {
          type: inline === "1" ? row.mimeType : "application/octet-stream",
          disposition:
            (inline === "1" ? "inline" : "attachment") +
            "; filename*=UTF-8''" +
            encodeURIComponent(name).replace(/'/g, "%27"),
        });
      }
      let entry = name;
      for (let i = 2; names.has(entry.toLowerCase()); i++) entry = i + "-" + name;
      names.add(entry.toLowerCase());
      zip.file(entry, bytes);
    }
    return new StreamableFile(zip.generate({ type: "nodebuffer" }), {
      type: "application/zip",
      disposition: 'attachment; filename="Ban-scan-hop-dong.zip"',
    });
  }
}
