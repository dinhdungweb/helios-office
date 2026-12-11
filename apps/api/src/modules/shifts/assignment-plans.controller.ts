import { BadRequestException, Body, Controller, Delete, Get, Param, Post, UseGuards } from "@nestjs/common";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";
import { AssignmentPlansService } from "./assignment-plans.service";
import { IsObject, IsOptional, IsString, MaxLength } from "class-validator";
class WithdrawAssignmentPlanDto {
  @IsString() @MaxLength(40) updatedAt!: string;
  @IsString() @MaxLength(500) reason!: string;
}
class DeleteAssignmentPlanDto {
  @IsString() @MaxLength(40) updatedAt!: string;
}
class SaveAssignmentPlanDto {
  @IsString() @MaxLength(180) title!: string;
  @IsObject() config!: Record<string, unknown>;
  @IsOptional() @IsString() id?: string;
  @IsOptional() @IsString() updatedAt?: string;
}
@Controller("shift-assignment-plans")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
export class AssignmentPlansController {
  constructor(private readonly plans: AssignmentPlansService) {}
  @Get("options") options(@CurrentUser() user: AuthenticatedUser) { return this.plans.options(user); }
  @Get("files") files(@CurrentUser() user: AuthenticatedUser) { return this.plans.files(user); }
  @Get(":id/history") history(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.plans.history(user, id); }

  @Post(":id/withdraw") withdraw(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: WithdrawAssignmentPlanDto) {
    return this.plans.withdraw(user, id, body.updatedAt, body.reason);
  }

  @Delete(":id") remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: DeleteAssignmentPlanDto) {
    return this.plans.remove(user, id, body.updatedAt);
  }

  @Get(":id") find(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.plans.find(user, id); }
  @Post() save(@CurrentUser() user: AuthenticatedUser, @Body() body: SaveAssignmentPlanDto) {
    if (!user.account) throw new BadRequestException("Tài khoản chưa sẵn sàng.");
    return this.plans.save(user, body.title, body.config, body.id, body.updatedAt);
  }
}
