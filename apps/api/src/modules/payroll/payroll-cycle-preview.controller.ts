import { PayrollCycleIdPipe } from "./payroll-cycle-id.pipe";
import { PayrollCalculationRunsService } from "./payroll-calculation-runs.service";
import { BadRequestException, Body, Controller, Get, Header, HttpCode, Param, Post, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { PayrollCyclePreviewDto } from "./payroll-cycle-preview.dto";
import { PayrollCyclePreviewService } from "./payroll-cycle-preview.service";
import { PayrollCycleCalculationDto, RecalculatePayrollRowDto } from "./payroll-cycle-calculation.dto";
import { PayrollCycleCalculationService } from "./payroll-cycle-calculation.service";
import { readPayrollFieldImport } from "./payroll-cycle-field-import";
import { PAYROLL_IMPORT_MAX_BYTES } from "./payroll-workbook";

const importLimits = { fileSize: PAYROLL_IMPORT_MAX_BYTES, files: 1, fields: 1, fieldSize: 8192 };

function workbookRows(options: string, file?: Express.Multer.File) {
  if (!file?.originalname.toLowerCase().endsWith(".xlsx") || !file.buffer?.length) {
    throw new BadRequestException("Chọn tệp bảng lương .xlsx.");
  }
  return readPayrollFieldImport(file.buffer, options);
}

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-cycles")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollCyclePreviewController {
  constructor(private readonly previews: PayrollCyclePreviewService, private readonly calculations: PayrollCycleCalculationService, private readonly runs: PayrollCalculationRunsService) {}

  @Post(":id/preview")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @SkipAudit()
  @ApiOperation({ summary: "Tính thử kỳ lương của một nhân sự bằng bảng công đã chốt" })
  preview(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @Body() input: PayrollCyclePreviewDto) {
    return this.previews.preview(user, id, input);
  }

  @Post(":id/calculate")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  calculate(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @Body() input: PayrollCycleCalculationDto) {
    return this.calculations.calculate(user, id, input);
  }

  @Post(":id/recalculate")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  recalculate(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @Body() input: RecalculatePayrollRowDto) {
    return this.calculations.calculate(user, id, input);
  }

  @Post(":id/recalculate-all")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  recalculateAll(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    return this.runs.request(user, id);
  }

  @Get(":id/calculation-run")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  calculationRun(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    return this.runs.latest(user, id).then(run => ({ run }));
  }

  @Post(":id/import")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  @UseInterceptors(FileInterceptor("file", { limits: importLimits }))
  async importFields(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string,
    @Body("options") options: string, @UploadedFile() file?: Express.Multer.File) {
    return this.calculations.importFields(user, id, await workbookRows(options, file));
  }

  @Post(":id/import-notes")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  @UseInterceptors(FileInterceptor("file", { limits: importLimits }))
  async importNotes(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string,
    @Body("options") options: string, @UploadedFile() file?: Express.Multer.File) {
    return this.calculations.importFields(user, id, await workbookRows(options, file), "notes");
  }
}
