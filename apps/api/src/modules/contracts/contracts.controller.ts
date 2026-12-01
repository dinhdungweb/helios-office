import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiConsumes, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { FilesService } from "../../common/files/files.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ContractListQueryDto, CreateContractAppendixDto, CreateContractDto, RenewContractDto, TerminateContractDto, UpdateContractDto } from "./contracts.dto";
import { ContractsService } from "./contracts.service";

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
    private readonly files: FilesService
  ) {}

  @Get()
  @ApiOkResponse({ description: "Contracts within the caller's data scope; status read from the dates." })
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ContractListQueryDto) {
    return this.contracts.list(user, query);
  }

  @Get("me")
  mine(@CurrentUser() user: AuthenticatedUser) {
    return this.contracts.mine(user);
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
