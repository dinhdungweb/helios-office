import { MAX_COMMENT_FILES } from "../../common/discussion/comment-content";
import { EditRecordCommentDto, RequiredVersionDto, ThreadCommentDto } from "../../common/discussion/thread.dto";
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Put, Query, UseGuards, UploadedFile, UploadedFiles, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { RequestAttachmentPolicy } from "./request-attachment.policy";
import { ApiConsumes, ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CommentUploads } from "../../common/discussion/comment.dto";
import { CreateOnBehalfDto, CreateRequestDto, FinalRequestDecisionDto, ReasonDto, RequestFollowersDto, RequestLabelsDto, RequestListQueryDto, SubmitOnBehalfDto, UpdateRequestDto } from "./requests.dto";
import { RequestsService } from "./requests.service";

// Anyone signed in creates and follows their own requests; seeing other people's needs
// permission.requests.view, checked per request in the service (docs/design/approval-engine.md §10).
@ApiTags("requests")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("requests")
export class RequestsController {
  constructor(private readonly requests: RequestsService, private readonly attachments: RequestAttachmentPolicy) {}

  @Get()
  @ApiOkResponse({ description: "Requests by box: mine, to_approve, processed, following, all (HR, data scope) (LV-03)." })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: RequestListQueryDto) {
    return this.requests.list(user, query);
  }

  @Get("types")
  @ApiOkResponse({ description: "Request types that can be created, with the fields workflow conditions can use." })
  types() {
    return this.requests.types();
  }

  @Get("participants")
  @ApiOkResponse({ description: "Compatibility route. Use GET /directory?purpose=participants. Scheduled for removal in Phase 9." })
  participants(@CurrentUser() user: AuthenticatedUser) {
    return this.requests.participants(user);
  }

  @Get("creation-targets")
  creationTargets(@CurrentUser() user: AuthenticatedUser, @Query("q") q?: string) {
    return this.requests.creationTargets(user, typeof q === "string" ? q.trim().slice(0, 120) : "");
  }

  @Post("on-behalf")
  createOnBehalf(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateOnBehalfDto) {
    return this.requests.createOnBehalf(user, dto);
  }

  @Post("on-behalf/submit")
  submitOnBehalf(@CurrentUser() user: AuthenticatedUser, @Body() dto: SubmitOnBehalfDto) {
    return this.requests.submitOnBehalf(user, dto.requestIds);
  }

  @Get("labels")
  @ApiOkResponse({ description: "Labels requests can carry, and whether I may put them on (LV-40)." })
  labels(@CurrentUser() user: AuthenticatedUser) {
    return this.requests.labels(user);
  }

  @Put(":id/labels")
  @ApiOkResponse({ description: "Set the labels of a request in my management scope (LV-40)." })
  setLabels(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: RequestLabelsDto) {
    return this.requests.setLabels(user, id, dto.labelIds);
  }

  @Patch(":id/followers")
  followers(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: RequestFollowersDto) {
    return this.requests.updateFollowers(user, id, dto);
  }

  @Post(":id/attachments")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  attachment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @UploadedFile() file?: Express.Multer.File) {
    if (!user.account?.employeeId) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự.");
    if (!file?.size) throw new BadRequestException("Hãy chọn file đính kèm.");
    return this.attachments.upload(user, id, file);
  }

  @Get(":id")
  @ApiOkResponse({ description: "Request detail with steps and what the viewer may do (LV-04)." })
  detail(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.requests.detail(user, id);
  }

  @Post()
  @ApiOkResponse({ description: "Create a request; submit: true sends it for approval (LV-02)." })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateRequestDto) {
    return this.requests.create(user, dto);
  }

  @Patch(":id")
  @ApiOkResponse({ description: "Edit a draft or returned request. For calendar requests awaiting first review, a version is required and saving restarts approval atomically (LV-05)." })
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdateRequestDto) {
    return this.requests.update(user, id, dto);
  }

  @Post(":id/submit")
  @ApiOkResponse({ description: "Send a draft or returned request for approval (LV-02)." })
  submit(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.requests.submit(user, id);
  }

  @Post(":id/final-decision")
  @ApiOkResponse({ description: "Complete or reject a pending request as a configured supreme approver." })
  finalDecision(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: FinalRequestDecisionDto) {
    return this.requests.finalDecision(user, id, dto);
  }

  @Post(":id/recall")
  @ApiOkResponse({ description: "Take a pending request back to draft while nobody acted on it (LV-06)." })
  recall(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.requests.recall(user, id);
  }

  @Post(":id/cancel")
  @ApiOkResponse({ description: "Cancel a request; an approved one only by HR, with a reason (LV-06)." })
  cancel(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: ReasonDto) {
    return this.requests.cancel(user, id, dto.reason);
  }

  @Get(":id/comments")
  @ApiOkResponse({ description: "Comments on a request (LV-07)." })
  comments(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.requests.comments(user, id);
  }

  @Post(":id/comments")
  @CommentUploads(1)
  @ApiOkResponse({ description: "Comment on a request (LV-07)." })
  addComment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: ThreadCommentDto, @UploadedFiles() files?: Express.Multer.File[]) {
    return this.requests.addComment(user, id, dto.body ?? "", dto.bodyHtml, files, dto.parentId);
  }

  @Patch(":id/comments/:commentId")
  @CommentUploads(1 + MAX_COMMENT_FILES)
  editComment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("commentId") commentId: string,
    @Body() dto: EditRecordCommentDto, @UploadedFiles() files?: Express.Multer.File[]) {
    return this.requests.changeComment(user, id, commentId, dto.updatedAt, dto, files);
  }

  @Delete(":id/comments/:commentId")
  deleteComment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("commentId") commentId: string,
    @Query() dto: RequiredVersionDto) {
    return this.requests.changeComment(user, id, commentId, dto.updatedAt);
  }
}
