import { PayrollCycleIdPipe } from "./payroll-cycle-id.pipe";
import { BadRequestException, Controller, Get, Header, Param, Post, UploadedFile, UseGuards, UseInterceptors } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { PayrollCycleAttachmentsService } from "./payroll-cycle-attachments.service";

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-cycles")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireTwoFactorStepUp("payroll")
export class PayrollCycleAttachmentsController {
  constructor(private readonly attachments: PayrollCycleAttachmentsService) {}

  @Get(":id/attachments")
  @RequireAnyPermission("permission.payroll.view", "permission.payroll.manage")
  @Header("Cache-Control", "private, no-store")
  list(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    return this.attachments.list(user, id);
  }

  @Post(":id/attachments")
  @RequirePermissions("permission.payroll.manage")
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(FileInterceptor("file", { limits: { files: 1, fields: 0, fileSize: 10 * 1024 * 1024 } }))
  @SkipAudit()
  upload(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @UploadedFile() file?: Express.Multer.File) {
    if (!file?.size) throw new BadRequestException("Hãy chọn tài liệu cần đính kèm.");
    return this.attachments.upload(user, id, file);
  }
}
