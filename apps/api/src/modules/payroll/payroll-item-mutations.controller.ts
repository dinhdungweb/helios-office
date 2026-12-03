import { Body, Controller, Param, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { PayrollCycleMutationsService } from "./payroll-cycle-mutations.service";

import { UpdatePayrollItemDto } from "./payroll-cycle-mutations.dto";

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-items")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollItemMutationsController {
  constructor(private readonly mutations: PayrollCycleMutationsService) {}

  @Patch(":id")
  @SkipAudit()
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: UpdatePayrollItemDto) {
    return this.mutations.updateItem(user, id, dto.net);
  }
}
