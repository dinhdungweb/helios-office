import { BadRequestException, Body, Controller, Get, Header, Post, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { PAYROLL_IMPORT_MAX_BYTES } from "./payroll-workbook";
import { ConfirmPayrollWorkbookDto, PayrollWorkbookDto } from "./payroll-workbook.dto";
import { PayrollWorkbookService } from "./payroll-workbook.service";

const limits = { fileSize: PAYROLL_IMPORT_MAX_BYTES, files: 1, fields: 12, fieldSize: 2048 };

function excelBuffer(file?: Express.Multer.File) {
  if (!file?.originalname.toLowerCase().endsWith(".xlsx") || !file.buffer?.length) {
    throw new BadRequestException("Chọn tệp bảng lương .xlsx.");
  }
  return file.buffer;
}

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-cycles/import")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollWorkbookController {
  constructor(private readonly workbooks: PayrollWorkbookService) {}

  @Get("history")
  @Header("Cache-Control", "private, no-store")
  history(@CurrentUser() user: AuthenticatedUser) {
    return this.workbooks.history(user);
  }

  @Post("preview")
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(FileInterceptor("file", { limits }))
  preview(@CurrentUser() user: AuthenticatedUser, @Body() input: PayrollWorkbookDto, @UploadedFile() file?: Express.Multer.File) {
    return this.workbooks.preview(user, input, excelBuffer(file));
  }

  @Post("commit")
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(FileInterceptor("file", { limits }))
  commit(@CurrentUser() user: AuthenticatedUser, @Body() input: ConfirmPayrollWorkbookDto, @UploadedFile() file?: Express.Multer.File) {
    return this.workbooks.commit(user, input, excelBuffer(file));
  }
}
