import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { IsArray, IsInt, Max, Min, ArrayMaxSize } from "class-validator";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import {
  LeavePolicySettingsService,
  LEAVE_POLICY_PERMISSION,
} from "./leave-policy-settings.service";
class SaveLeavePolicyDto {
  @IsInt() @Min(0) revision!: number;
  @IsInt() @Min(1) @Max(31) monthlyStartDay!: number;
  @IsArray() @ArrayMaxSize(50) policies!: unknown[];
}
@ApiTags("leave")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(LEAVE_POLICY_PERMISSION)
@Controller("leave-policy")
export class LeavePolicyController {
  constructor(private readonly settings: LeavePolicySettingsService) {}
  @Get() get(@CurrentUser() user: AuthenticatedUser) {
    return this.settings.get(user);
  }
  @Get("options") options(@CurrentUser() user: AuthenticatedUser) {
    return this.settings.options(user);
  }
  @Put() save(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: SaveLeavePolicyDto,
  ) {
    return this.settings.save(user, body);
  }
}
