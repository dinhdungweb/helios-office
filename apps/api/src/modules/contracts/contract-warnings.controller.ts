import { Body, Controller, Delete, Get, Param, Post, Put, UseGuards } from "@nestjs/common";
import { ContractWarningsService } from "./contract-warnings.service";
import { WarningDto } from "./contract-warning-rules";
import { CONTRACT_VIEW_KEYS } from "./contracts.service";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
@ApiTags("contracts")
@ApiBearerAuth()
@Controller("contract-warnings")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class ContractWarningsController {
  constructor(private readonly service: ContractWarningsService) {}
  @Get("menu")
  @RequireAnyPermission(...CONTRACT_VIEW_KEYS)
  menu(@CurrentUser() user: AuthenticatedUser) {
    return this.service.menu(user);
  }
  @Get("results")
  @RequireAnyPermission(...CONTRACT_VIEW_KEYS)
  results(@CurrentUser() user: AuthenticatedUser) {
    return this.service.results(user);
  }
  @Get() list(@CurrentUser() user: AuthenticatedUser) {
    return this.service.list(user);
  }
  @Get("options") options(@CurrentUser() user: AuthenticatedUser) {
    return this.service.options(user);
  }
  @Post() add(@CurrentUser() user: AuthenticatedUser, @Body() dto: WarningDto) {
    return this.service.change(user, null, dto);
  }
  @Put(":id") edit(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: WarningDto) {
    return this.service.change(user, id, dto);
  }
  @Delete(":id") remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.service.change(user, id);
  }
}
