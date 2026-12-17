import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { requestTargetForOptions } from "../requests/request-creation-scope";
import { LEAVE_MANAGE_PERMISSION } from "./leave-balances.service";
import { CreateLeaveTypeDto, LeaveTypeHistoryDto, UpdateLeaveTypeDto } from "./leave.dto";
import { LeaveTypesService } from "./leave-types.service";

// Everyone reads the list (the leave form needs it); changing it needs permission.leave.manage.
@ApiTags("leave")
@UseGuards(JwtAuthGuard, PermissionGuard)
@ApiBearerAuth()
@Controller("leave-types")
export class LeaveTypesController {
  constructor(
    private readonly leaveTypes: LeaveTypesService,
    private readonly dataScope: DataScopeService,
    private readonly prisma: PrismaService
  ) {}

  @Get()
  @ApiOkResponse({ description: "Leave types (LV-09)." })
  findAll(@Query("includeArchived") includeArchived?: string) {
    return this.leaveTypes.findAll(includeArchived === "true");
  }

  @Get("options")
  @ApiOkResponse({ description: "Leave types I, or the person I am creating a request for, may choose (LV-37)." })
  async options(@CurrentUser() user: AuthenticatedUser, @Query("employeeId") employeeId?: string) {
    return this.leaveTypes.optionsFor(await requestTargetForOptions(this.prisma, this.dataScope, user, employeeId));
  }

  @Get("catalog")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  @ApiOkResponse({ description: "Every leave type with its rules, and the departments, positions and people to choose from (LV-37)." })
  catalog() {
    return this.leaveTypes.catalog();
  }

  @Get(":id/history")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  @ApiOkResponse({ description: "Changes made to a leave type." })
  history(@Param("id") id: string, @Query() query: LeaveTypeHistoryDto) {
    return this.leaveTypes.history(id, query);
  }

  @Post()
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  @ApiOkResponse({ description: "Add a leave type." })
  create(@Body() dto: CreateLeaveTypeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.leaveTypes.create(dto, user.account?.employeeId ?? undefined, user.account?.id);
  }

  @Patch(":id")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  @ApiOkResponse({ description: "Edit or archive a leave type." })
  update(@Param("id") id: string, @Body() dto: UpdateLeaveTypeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.leaveTypes.update(id, dto, user.account?.employeeId ?? undefined, user.account?.id);
  }

  @Delete(":id")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  @ApiOkResponse({ description: "Delete a leave type no request or balance uses." })
  remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.leaveTypes.remove(id, user.account?.employeeId ?? undefined, user.account?.id);
  }
}
