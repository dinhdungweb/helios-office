import { Body, Controller, Get, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { ChangeCompensation, CompensationQuery, CompensationReports, ImportRows } from "./compensation-reports";
import { CompensationSettingsDto } from "./compensation-rules";
import { BALANCE_VIEW_PERMISSIONS, LEAVE_MANAGE_PERMISSION } from "./leave-balances.service";

@ApiTags("leave")
@ApiBearerAuth()
@Controller("leave-reports/compensatory")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class CompensationReportController {
  constructor(private readonly service: CompensationReports) {}
  @Get("settings")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  settings(@CurrentUser() user: AuthenticatedUser) {
    return this.service.settings(user);
  }
  @Put("settings")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  saveSettings(@CurrentUser() user: AuthenticatedUser, @Body() body: CompensationSettingsDto) {
    return this.service.saveSettings(user, body);
  }
  @Get("imports")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  imports(@CurrentUser() user: AuthenticatedUser) {
    return this.service.imports(user);
  }
  @Post("imports")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  importRows(@CurrentUser() user: AuthenticatedUser, @Body() input: ImportRows) {
    return this.service.importRows(user, input);
  }

  @Get()
  @RequireAnyPermission(...BALANCE_VIEW_PERMISSIONS)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: CompensationQuery) {
    return this.service.list(user, query);
  }
  @Post()
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  change(@CurrentUser() user: AuthenticatedUser, @Body() input: ChangeCompensation) {
    return this.service.change(user, input);
  }
}
