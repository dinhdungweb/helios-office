import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { ATTENDANCE_READ_PERMISSIONS as READ, ATTENDANCE_SETUP_PERMISSION as MANAGE } from "./automatic-attendance.permissions";
import { AttendanceTemplateDto, AttendanceTemplateStatusDto, AttendanceTemplateQueryDto, AttendanceTemplateReportDto } from "./attendance-template.dto";
import { AttendanceTemplateService } from "./attendance-template.service";
@ApiTags("attendance")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...READ)
@Controller("attendance-templates")
export class AttendanceTemplateController {
  constructor(private readonly service:AttendanceTemplateService){}
  @Get() list(@CurrentUser() user:AuthenticatedUser,@Query() query:AttendanceTemplateQueryDto){return this.service.list(user,query);}
  @Get("options") @RequirePermissions(MANAGE) options(@CurrentUser() user:AuthenticatedUser){return this.service.options(user);}
  @Post() @RequirePermissions(MANAGE) create(@CurrentUser() user:AuthenticatedUser,@Body() body:AttendanceTemplateDto){return this.service.create(user,body);}
  @Post("status") @RequirePermissions(MANAGE) setStatus(@CurrentUser() user:AuthenticatedUser,@Body() body:AttendanceTemplateStatusDto){return this.service.setStatus(user,body.ids,body.active);}
  @Get(":id") detail(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string){return this.service.detail(user,id);}
  @Patch(":id") @RequirePermissions(MANAGE) update(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Body() body:AttendanceTemplateDto){return this.service.update(user,id,body);}
  @Get(":id/report") report(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Query() query:AttendanceTemplateReportDto){return this.service.report(user,id,query);}
}
