import { MAX_COMMENT_FILES } from "../../common/discussion/comment-content";
import { EditRecordCommentDto, RequiredVersionDto } from "../../common/discussion/thread.dto";
import { CommentUploads } from "../../common/discussion/comment.dto";
import { WidgetQuery, InsuranceEntry } from "./contract-statistics";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query, UploadedFile, UploadedFiles, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { FilesService } from "../../common/files/files.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ContractEditorInput, ContractEditorQuery, ContractColumnQuery, DeleteContractDto, ContractCommentDto, ContractListQueryDto, CreateContractAppendixDto, CreateContractDto, RenewContractDto, TerminateContractDto, UpdateContractDto } from "./contracts.dto";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { ContractExpiryService, ExpiringContractsQueryDto } from "./contract-expiry.service";
import { ContractTemplatesService } from "./contract-templates.service";
import { RenderContractDto } from "./contract-templates.dto";
import { CONTRACT_MANAGE_KEYS, CONTRACT_VIEW_KEYS, ContractsService } from "./contracts.service";

const SCAN_MAX_BYTES = 10 * 1024 * 1024;

// CT-01 → CT-07, CT-12 (Phase 4 task 5). Access is checked per contract in the service: HR within
// their data scope (permission.hrm-contracts.* or the profile keys), the employee for their own.
@ApiTags("contracts")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("contracts")
export class ContractsController {
  constructor(
    private readonly contracts: ContractsService,
    private readonly files: FilesService,
    private readonly templates: ContractTemplatesService,
    private readonly expiry: ContractExpiryService
  ) {}

  @Get()
  @ApiOkResponse({ description: "Contracts within the caller's data scope; status read from the dates." })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ContractListQueryDto) {
    return this.contracts.list(user, query);
  }

  @Get("form/draft")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  editorDraft(@CurrentUser() user: AuthenticatedUser, @Query() query: ContractEditorQuery) {
    return this.contracts.editorDraft(user, query.slot);
  }

  @Post("form/draft")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  saveEditorDraft(@CurrentUser() user: AuthenticatedUser, @Body() input: ContractEditorInput) {
    return this.contracts.saveEditorDraft(user, input);
  }

  @Delete("form/draft/:id")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  discardEditorDraft(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() input: DeleteContractDto) {
    return this.contracts.discardEditorDraft(user, id, input.updatedAt);
  }

  @Get("directory/options")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_VIEW_KEYS)
  directoryOptions(@CurrentUser() user: AuthenticatedUser) {
    return this.contracts.directoryOptions(user);
  }

  @Post("directory/salaries")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_VIEW_KEYS)
  directorySalaries(@CurrentUser() user: AuthenticatedUser, @Body() input: ContractColumnQuery) {
    return this.contracts.directorySalaries(user, input.ids);
  }

  @Post("directory/statistics")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_VIEW_KEYS)
  queryStatistics(@CurrentUser() user: AuthenticatedUser, @Body() input: WidgetQuery) {
    return this.contracts.directoryStatistics(user, input);
  }

  @Get("directory/insurance")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...EMPLOYEE_MANAGE_KEYS)
  insuranceRegister(@CurrentUser() user: AuthenticatedUser, @Query("q") query?: string, @Query("employeeId") employeeId?: string) {
    return this.contracts.insuranceRegister(user, query, employeeId);
  }

  @Post("directory/insurance")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...EMPLOYEE_MANAGE_KEYS)
  addInsurance(@CurrentUser() user: AuthenticatedUser, @Body() input: InsuranceEntry) {
    return this.contracts.changeInsurance(user, input);
  }

  @Delete("directory/insurance/:id")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...EMPLOYEE_MANAGE_KEYS)
  removeInsurance(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.contracts.changeInsurance(user, id);
  }

  @Get("directory/statistics")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_VIEW_KEYS)
  directoryStatistics(@CurrentUser() user: AuthenticatedUser) {
    return this.contracts.directoryStatistics(user);
  }

  @Get("me")
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.contracts.mine(user);
  }

  @Get("expiring")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_VIEW_KEYS)
  expiring(@CurrentUser() user: AuthenticatedUser, @Query() query: ExpiringContractsQueryDto) {
    return this.expiry.list(user, query.days);
  }

  @Get("employee/:employeeId/salary-grades")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  salaryGrades(@CurrentUser() user: AuthenticatedUser, @Param("employeeId") employeeId: string) {
    return this.contracts.salaryGrades(user, employeeId);
  }

  @Get(":id")
  @ApiOkResponse({ description: "One contract with its appendices, scans and (when allowed) salary." })
  detail(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.contracts.detail(user, id);
  }

  @Post()
  @ApiOkResponse({ description: "Create a contract; refused when it overlaps another active contract of the employee." })
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateContractDto) {
    return this.contracts.create(user, body);
  }

  @Post(":id/comments")
  @CommentUploads(1)
  addComment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() input: ContractCommentDto,
    @UploadedFiles() files?: Express.Multer.File[]) {
    return this.contracts.addComment(user, id, input.body ?? "", input.bodyHtml, files, input.parentId);
  }

  @Patch(":id/comments/:commentId")
  @CommentUploads(1 + MAX_COMMENT_FILES)
  editComment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("commentId") commentId: string,
    @Body() dto: EditRecordCommentDto, @UploadedFiles() files?: Express.Multer.File[]) {
    return this.contracts.changeComment(user, id, false, commentId, dto.updatedAt, dto, files);
  }

  @Delete(":id/comments/:commentId")
  deleteComment(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("commentId") commentId: string,
    @Query() dto: RequiredVersionDto) {
    return this.contracts.changeComment(user, id, false, commentId, dto.updatedAt);
  }

  @Delete(":id")
  @UseGuards(PermissionGuard)
  @RequireAnyPermission(...CONTRACT_MANAGE_KEYS)
  removeContract(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() input: DeleteContractDto) {
    return this.contracts.removeContract(user, id, input.updatedAt);
  }

  @Patch(":id")
  @ApiOkResponse({ description: "Edit a contract that is neither terminated nor replaced." })
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: UpdateContractDto) {
    return this.contracts.update(user, id, body);
  }

  @Post(":id/renew")
  @ApiOkResponse({ description: "New contract from startDate; this one ends the day before (superseded)." })
  renew(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: RenewContractDto) {
    return this.contracts.renew(user, id, body);
  }

  @Post(":id/terminate")
  @ApiOkResponse({ description: "Terminate (thanh lý) the contract on a date, with a reason." })
  terminate(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: TerminateContractDto) {
    return this.contracts.terminate(user, id, body);
  }

  @Get(":id/appendices")
  @ApiOkResponse({ description: "Appendices of a contract." })
  appendices(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.contracts.listAppendices(user, id);
  }

  @Post(":id/appendices")
  @ApiOkResponse({ description: "Add an appendix; with salary, a salary profile row from its date." })
  addAppendix(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: CreateContractAppendixDto) {
    return this.contracts.createAppendix(user, id, body);
  }

  @Post(":id/render")
  render(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: RenderContractDto) {
    return this.templates.render(user, id, body.templateId);
  }

  @Post(":id/files")
  @ApiConsumes("multipart/form-data")
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: SCAN_MAX_BYTES, files: 1 } }))
  @ApiOkResponse({ description: "Upload a signed scan (PDF / image, max 10 MB); removed with DELETE /files/:id." })
  async upload(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException("Chọn tệp cần tải lên.");
    await this.contracts.requireManage(user, id);
    return this.files.uploadDirect(user, "contract_scan", id, file);
  }
}
