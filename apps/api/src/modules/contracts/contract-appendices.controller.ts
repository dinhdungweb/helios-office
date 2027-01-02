import { MAX_COMMENT_FILES } from "../../common/discussion/comment-content";
import { EditRecordCommentDto, RequiredVersionDto } from "../../common/discussion/thread.dto";
import { CommentUploads } from "../../common/discussion/comment.dto";
import { ContractTemplatesService } from "./contract-templates.service";
import { RenderAppendixDto, TerminateAppendixDto } from "./contracts.dto";
import { Header, StreamableFile } from "@nestjs/common";
import { FilesService } from "../../common/files/files.service";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  BadRequestException,
  Get,
  Post,
  UploadedFile, UploadedFiles,
  UseInterceptors,
  Body,
  Controller,
  Delete,
  Param,
  Patch,
  Query,
  UseGuards
} from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ContractCommentDto, UpdateContractAppendixDto } from "./contracts.dto";
import { ContractsService } from "./contracts.service";

// CT-07: one appendix. Its salary is history and cannot be changed here.
@ApiTags("contracts")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("contract-appendices")
export class ContractAppendicesController {
  constructor(
    private readonly contracts: ContractsService,
    private readonly files: FilesService,
    private readonly templates: ContractTemplatesService
  ) {}

  @Get(":id/reasons")
  reasons(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.contracts.appendixReasons(user, id);
  }

  @Post(":id/terminate")
  terminate(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() input: TerminateAppendixDto) {
    return this.contracts.terminateAppendix(user, id, input);
  }

  @Post(":id/render")
  @Header("Cache-Control", "private, no-store")
  async renderDocument(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Body() input: RenderAppendixDto
  ) {
    const file = await this.templates.renderAppendix(user, id, input);
    return new StreamableFile(file.body, {
      type: file.type,
      disposition: input.format === "preview" ? "inline" : "attachment"
    });
  }

  @Get(":id/activity")
  activity(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.contracts.appendixActivity(user, id);
  }

  @Post(":id/comments")
  @CommentUploads(1)
  comment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() input: ContractCommentDto,
    @UploadedFiles() files?: Express.Multer.File[]) {
    return this.contracts.addAppendixComment(user, id, input.body ?? "", input.bodyHtml, files, input.parentId);
  }

  @Patch(":id/comments/:commentId")
  @CommentUploads(1 + MAX_COMMENT_FILES)
  editComment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("commentId") commentId: string,
    @Body() dto: EditRecordCommentDto, @UploadedFiles() files?: Express.Multer.File[]) {
    return this.contracts.changeComment(user, id, true, commentId, dto.updatedAt, dto, files);
  }

  @Delete(":id/comments/:commentId")
  deleteComment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("commentId") commentId: string,
    @Query() dto: RequiredVersionDto) {
    return this.contracts.changeComment(user, id, true, commentId, dto.updatedAt);
  }

  @Post(":id/files")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  uploadScan(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @UploadedFile() file?: Express.Multer.File
  ) {
    if (!file) throw new BadRequestException("Chọn tệp cần tải lên.");
    // The contract scan policy resolves the prefixed owner to the parent's scope.
    return this.files.uploadDirect(user, "contract_scan", "appendix:" + id, file);
  }

  @Patch(":id")
  @ApiOkResponse({ description: "Edit an appendix (not its salary)." })
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: UpdateContractAppendixDto) {
    return this.contracts.updateAppendix(user, id, body);
  }

  @Delete(":id")
  @ApiOkResponse({ description: "Delete an appendix that changed no salary." })
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.contracts.deleteAppendix(user, id);
  }
}
