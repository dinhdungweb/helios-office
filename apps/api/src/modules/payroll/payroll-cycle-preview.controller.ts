import { Body, Controller, Header, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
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

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-cycles")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollCyclePreviewController {
  constructor(private readonly previews: PayrollCyclePreviewService) {}

  @Post(":id/preview")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @SkipAudit()
  @ApiOperation({ summary: "Tính thử kỳ lương của một nhân sự bằng bảng công đã chốt" })
  preview(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() input: PayrollCyclePreviewDto) {
    return this.previews.preview(user, id, input);
  }
}
