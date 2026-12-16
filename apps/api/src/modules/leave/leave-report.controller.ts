import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import {
  RequireAnyPermission,
  RequirePermissions,
} from "../auth/permissions.decorator";
import {
  BALANCE_VIEW_PERMISSIONS,
  LEAVE_MANAGE_PERMISSION,
} from "./leave-balances.service";
import { LeaveReportService } from "./leave-report.service";
import { LeaveReportQueryDto, SaveLeaveManualDto } from "./leave-report.dto";
@ApiTags("leave")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...BALANCE_VIEW_PERMISSIONS)
@Controller("leave-reports")
export class LeaveReportController {
  constructor(private readonly reports: LeaveReportService) {}
  @Get() list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: LeaveReportQueryDto,
  ) {
    return this.reports.list(user, query);
  }
  @Get("options") options(@CurrentUser() user: AuthenticatedUser) {
    return this.reports.options(user);
  }
  @Get("import-histories") histories(@CurrentUser() user: AuthenticatedUser) {
    return this.reports.histories(user);
  }
  @Get(":employeeId/entries") entries(
    @CurrentUser() user: AuthenticatedUser,
    @Param("employeeId") id: string,
    @Query() query: LeaveReportQueryDto,
  ) {
    return this.reports.entries(
      user,
      id,
      query.year ??
        Number(
          new Intl.DateTimeFormat("en", {
            timeZone: "Asia/Ho_Chi_Minh",
            year: "numeric",
          }).format(new Date()),
        ),
    );
  }
  @Post(":employeeId/entries")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  save(
    @CurrentUser() user: AuthenticatedUser,
    @Param("employeeId") id: string,
    @Body() dto: SaveLeaveManualDto,
  ) {
    return this.reports.save(user, id, dto);
  }
  @Post(":employeeId/recalculate")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  recalculate(
    @CurrentUser() user: AuthenticatedUser,
    @Param("employeeId") id: string,
    @Body() query: LeaveReportQueryDto,
  ) {
    return this.reports.recalculate(
      user,
      id,
      query.year ??
        Number(
          new Intl.DateTimeFormat("en", {
            timeZone: "Asia/Ho_Chi_Minh",
            year: "numeric",
          }).format(new Date()),
        ),
      query.month,
    );
  }
}
