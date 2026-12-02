import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { CreatePayrollCycleDto } from "./payroll-cycle.dto";
import { PayrollCyclesService } from "./payroll-cycles.service";

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-cycles")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireTwoFactorStepUp("payroll")
export class PayrollCyclesController {
  constructor(private readonly cycles: PayrollCyclesService) {}

  @Get("summary")
  @RequireAnyPermission("permission.payroll.view", "permission.payroll.manage")
  list() {
    return this.cycles.listSummaries();
  }

  @Post()
  @RequirePermissions("permission.payroll.manage")
  @SkipAudit()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePayrollCycleDto) {
    return this.cycles.create(user, dto);
  }
}
