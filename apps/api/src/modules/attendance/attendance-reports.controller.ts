import { Body, Controller, Get, Param, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./automatic-attendance.permissions";
import { AttendanceReportQueryDto, AttendanceReportViewersDto } from "./attendance-reports.dto";
import { AttendanceReportsService } from "./attendance-reports.service";

// AT-39: Chấm công → Báo cáo, like 1Office. Data always stays within the caller's attendance scope.
@ApiTags("attendance")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...ATTENDANCE_READ_PERMISSIONS)
@Controller("attendance-reports")
export class AttendanceReportsController {
  constructor(private readonly service: AttendanceReportsService) {}

  @Get()
  @ApiOkResponse({ description: "Attendance reports the caller may open, with their viewers." })
  catalog(@CurrentUser() user: AuthenticatedUser) {
    return this.service.catalog(user);
  }

  @Get(":key")
  @ApiOkResponse({ description: "One attendance report: columns and rows for the range, department, search and template." })
  report(@CurrentUser() user: AuthenticatedUser, @Param("key") key: string, @Query() query: AttendanceReportQueryDto) {
    return this.service.report(user, key, query);
  }

  @Put(":key/viewers")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  @ApiOkResponse({ description: "Replace who may open the report; empty lists retain access for managers and company-wide attendance readers only." })
  setViewers(@CurrentUser() user: AuthenticatedUser, @Param("key") key: string, @Body() body: AttendanceReportViewersDto) {
    return this.service.setViewers(user, key, body.employeeIds, body.groupIds);
  }
}
