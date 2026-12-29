import { BadRequestException, Body, Controller, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { localDate } from "../attendance/engine/zoned-time";
import { PayrollFormulaError } from "./payroll-expression";
import { previewPayrollTemplate } from "./payroll-template-preview";
import { PayrollTemplatePreviewDto } from "./payroll-template-preview.dto";

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-templates")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollTemplatePreviewController {
  @Post("preview")
  @HttpCode(200)
  @ApiOperation({ summary: "Tính thử các cột trong mẫu bằng dữ liệu nhập vào" })
  preview(@Body() input: PayrollTemplatePreviewDto) {
    try {
      return previewPayrollTemplate(input, [], { month: localDate(Date.now(), "Asia/Ho_Chi_Minh").slice(0, 7) });
    } catch (error) {
      if (!(error instanceof PayrollFormulaError)) throw error;
      throw new BadRequestException(error.message);
    }
  }
}
