import { Body, Controller, Get, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { ContractPreviewDto, ContractSettingsDto, ContractSettingsService, policyPermissions } from "./contract-settings.service";

@ApiTags("contracts")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...policyPermissions)
@Controller("contract-settings")
export class ContractSettingsController {
  constructor(private readonly settings: ContractSettingsService) {}

  @Get()
  read(@CurrentUser() user: AuthenticatedUser) { return this.settings.get(user); }

  @Put()
  save(@CurrentUser() user: AuthenticatedUser, @Body() dto: ContractSettingsDto) {
    return this.settings.save(user, dto);
  }

  @Get("options")
  options() { return this.settings.options(); }

  @Get("preview")
  preview(@CurrentUser() user: AuthenticatedUser, @Query() dto: ContractPreviewDto) {
    return this.settings.preview(user, dto);
  }

  @Get("history")
  history(@CurrentUser() user: AuthenticatedUser) { return this.settings.history(user); }
}
