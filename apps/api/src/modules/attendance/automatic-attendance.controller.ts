import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./automatic-attendance.permissions";
import { AutomaticImportDto, AutomaticAttendanceCreateDto, AutomaticAttendanceDatesDto, AutomaticAttendanceDeleteDto, AutomaticAttendanceQueryDto } from "./automatic-attendance.dto";
import { AutomaticAttendanceService } from "./automatic-attendance.service";

@ApiTags("attendance")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...ATTENDANCE_READ_PERMISSIONS)
@Controller("automatic-attendance")
export class AutomaticAttendanceController {
  constructor(private readonly service: AutomaticAttendanceService) {}
  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: AutomaticAttendanceQueryDto) { return this.service.list(user, query); }
  @Get("options")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  options(@CurrentUser() user: AuthenticatedUser) { return this.service.options(user); }
  @Post("import")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  importRows(@CurrentUser() user: AuthenticatedUser, @Body() body: AutomaticImportDto) {
    return this.service.importRows(user, body.rows);
  }
  @Post("import-history/remove")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  removeImports(@CurrentUser() user: AuthenticatedUser, @Body() body: AutomaticAttendanceDeleteDto) {
    return this.service.removeImports(user, body.ids);
  }
  @Get("import-history")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  imports(@CurrentUser() user: AuthenticatedUser, @Query("job") job?: string) {
    return this.service.importHistory(user, job);
  }
  @Post()
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: AutomaticAttendanceCreateDto) { return this.service.create(user, body.rows); }
  @Patch(":id")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  update(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() body: AutomaticAttendanceDatesDto) { return this.service.update(user, id, body); }
  @Post("bulk-delete")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  removeMany(@CurrentUser() user:AuthenticatedUser,@Body() body:AutomaticAttendanceDeleteDto){return this.service.removeMany(user,body.ids);}
  @Delete(":id")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) { return this.service.remove(user, id); }
}
