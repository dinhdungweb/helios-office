import { starter } from "./template-catalog";
import { DOCX_MIME } from "./contract-docx";
import { DocumentDto, TemplateExportDto } from "./contract-templates.dto";
import {
  Header,
  StreamableFile,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { MAX_TEMPLATE_BYTES } from "./contract-docx";
import { CreateContractTemplateDto, UpdateContractTemplateDto } from "./contract-templates.dto";
import { ContractTemplatesService } from "./contract-templates.service";
import { CONTRACT_MANAGE_KEYS, CONTRACT_VIEW_KEYS } from "./contracts.service";

const limits = { fileSize: MAX_TEMPLATE_BYTES, files: 1 };

@ApiTags("contracts")
@UseGuards(JwtAuthGuard, PermissionGuard)
@ApiBearerAuth()
@Controller("contract-templates")
export class ContractTemplatesController {
  constructor(private readonly templates: ContractTemplatesService) {}

  @Get()
  @RequireAnyPermission(...CONTRACT_VIEW_KEYS)
  list(@CurrentUser() user: AuthenticatedUser, @Query("includeArchived") includeArchived?: string) {
    return this.templates.list(user, includeArchived === "true");
  }

  @Get(":id/history")
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  history(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.templates.history(user, id);
  }

  @Get("library/:kind")
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  library(@Param("kind") kind: string) {
    return new StreamableFile(starter(kind), { type: DOCX_MIME });
  }

  @Post(":id/preview")
  @Header("Cache-Control", "private, no-store")
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  async preview(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return new StreamableFile(await this.templates.preview(user, id), { type: "application/pdf" });
  }

  @Post("export")
  @Header("Cache-Control", "private, no-store")
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  async exportList(@CurrentUser() user: AuthenticatedUser, @Body() dto: TemplateExportDto) {
    return new StreamableFile(await this.templates.exportList(user, dto.ids), {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  }

  @Post(":id/document")
  @Header("Cache-Control", "private, no-store")
  @RequireAnyPermission(...CONTRACT_VIEW_KEYS)
  async document(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: DocumentDto) {
    const { body, type } = await this.templates.document(user, id, dto);
    return new StreamableFile(body, { type });
  }

  @Post()
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file", { limits }))
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateContractTemplateDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.templates.create(user, dto, file);
  }

  @Patch(":id")
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  @ApiConsumes("multipart/form-data", "application/json")
  @UseInterceptors(FileInterceptor("file", { limits }))
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() dto: UpdateContractTemplateDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.templates.update(user, id, dto, file);
  }

  @Delete(":id")
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.templates.remove(user, id);
  }
}
