import { Body, Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { CancelTerminationDto, ScheduleTerminationDto } from "./employee-lifecycle.dto";
import { EmployeeLifecycleService } from "./employee-lifecycle.service";
import { EMPLOYEE_MANAGE_KEYS } from "./employee-permissions";

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller("employees")
export class EmployeeLifecycleController {
  constructor(private readonly lifecycle: EmployeeLifecycleService, private readonly scope: DataScopeService) {}

  @Get(":id/termination")
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS)
  async current(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    await this.requireEmployee(user, id);
    return { termination: await this.lifecycle.current(id) };
  }

  @Post(":id/terminate")
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS)
  async schedule(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: ScheduleTerminationDto) {
    await this.requireEmployee(user, id);
    return this.lifecycle.schedule(id, body, { employeeId: user.account?.employeeId, accountId: user.account?.id });
  }

  @Delete(":id/termination")
  @HttpCode(204)
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS)
  async cancel(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: CancelTerminationDto) {
    await this.requireEmployee(user, id);
    await this.lifecycle.cancel(id, body.reason, { employeeId: user.account?.employeeId, accountId: user.account?.id });
  }

  @Post(":id/lock-account")
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS, "system.accounts.manage")
  async lockNow(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    await this.requireEmployee(user, id);
    return this.lifecycle.lockNow(id, { employeeId: user.account?.employeeId, accountId: user.account?.id });
  }

  private async requireEmployee(user: AuthenticatedUser, id: string) {
    await this.scope.assertEmployeeInScope(await this.scope.resolve(user, EMPLOYEE_MANAGE_KEYS), id);
  }
}
