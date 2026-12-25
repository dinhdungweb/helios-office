import {FileInterceptor} from "@nestjs/platform-express";
import {OpeningQuery,OpeningInput,openingTemplate} from "./overtime-opening";
import {UploadedFile,UseInterceptors,Header,StreamableFile} from "@nestjs/common";
import {CalculationFileDto} from "./calculation-data";
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { ATTENDANCE_READ_PERMISSIONS as READ, ATTENDANCE_SETUP_PERMISSION as MANAGE } from "./automatic-attendance.permissions";
import { AttendanceTemplateNavigationDto, AttendanceTemplatePeoplePreviewDto,AttendanceTemplateDto, AttendanceTemplateStatusDto, AttendanceTemplateQueryDto, AttendanceTemplateReportDto,AttendanceTemplateRecalculateDto,AttendanceTemplatePeriodDto } from "./attendance-template.dto";
import { AttendanceTemplateService } from "./attendance-template.service";
import {AttendanceTemplatePeriodService,TEMPLATE_LOCK_PERMISSION} from "./attendance-template-period.service";
@ApiTags("attendance")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...READ)
@Controller("attendance-templates")
export class AttendanceTemplateController {
  constructor(private readonly service:AttendanceTemplateService,private readonly periods:AttendanceTemplatePeriodService){}
  @Get() list(@CurrentUser() user:AuthenticatedUser,@Query() query:AttendanceTemplateQueryDto){return this.service.list(user,query);}
  @Get("navigation")
  @Header("Cache-Control", "private, no-store")
  navigation(@CurrentUser() user: AuthenticatedUser, @Query() query: AttendanceTemplateNavigationDto) {
    return this.service.navigation(user, query.month);
  }
  @Get("options") @RequirePermissions(MANAGE) options(@CurrentUser() user:AuthenticatedUser){return this.service.options(user);}
  @Get("keywords") keywords(){return this.service.keywords();}
  @Post() @RequirePermissions(MANAGE) create(@CurrentUser() user:AuthenticatedUser,@Body() body:AttendanceTemplateDto){return this.service.create(user,body);}
  @Post("people-preview") @RequirePermissions(MANAGE) previewPeople(@CurrentUser() user:AuthenticatedUser,@Body() body:AttendanceTemplatePeoplePreviewDto){return this.service.previewPeople(user,body);}
  @Post("status") @RequirePermissions(MANAGE) setStatus(@CurrentUser() user:AuthenticatedUser,@Body() body:AttendanceTemplateStatusDto){return this.service.setStatus(user,body.ids,body.active);}
  @Get("calculation-file")
  @Header("Cache-Control","private, no-store")
  async calculationFile(@CurrentUser() user:AuthenticatedUser,@Query() query:CalculationFileDto){
    const {body,filename}=await this.service.calculationFile(user,query);
    return new StreamableFile(body,{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",disposition:'attachment; filename="'+filename+'"',length:body.length});
  }
  @Get("overtime-opening/template") @RequirePermissions("permission.attendance.manage")
  downloadOpening(){return openingTemplate();}
  @Get("overtime-opening") @RequirePermissions("permission.attendance.manage")
  openingCount(@CurrentUser() user:AuthenticatedUser,@Query() query:OpeningQuery){
    return this.service.openingCount(user,query);
  }
  @Post("overtime-opening") @RequirePermissions("permission.attendance.manage")
  @UseInterceptors(FileInterceptor("file",{limits:{fileSize:5*1024*1024,files:1}}))
  openingImport(@CurrentUser() user:AuthenticatedUser,@Body() input:OpeningInput,@UploadedFile() file?:Express.Multer.File){
    return this.service.openingImport(user,input,file);
  }
  @Get(":id") detail(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string){return this.service.detail(user,id);}
  @Get(":id/people") people(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Query() query:AttendanceTemplateReportDto){return this.service.people(user,id,query);}
  @Patch(":id") @RequirePermissions(MANAGE) update(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Body() body:AttendanceTemplateDto){return this.service.update(user,id,body);}
  @Get(":id/report-version")
  @Header("Cache-Control", "private, no-store")
  reportVersion(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Query() query: AttendanceTemplateReportDto) {
    return this.service.reportVersion(user, id, query);
  }
  @Get(":id/report") report(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Query() query:AttendanceTemplateReportDto){return this.periods.report(user,id,query);}
  @Post(":id/period") @RequirePermissions(TEMPLATE_LOCK_PERMISSION) period(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Body() body:AttendanceTemplatePeriodDto){return this.periods.change(user,id,body);}
  @Post(":id/recalculate") @RequirePermissions(MANAGE) recalculate(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Body() body:AttendanceTemplateRecalculateDto){return this.service.recalculate(user,id,body.month,body.mode);}
  @Get(":id/history") history(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Query() query:AttendanceTemplateReportDto){return this.service.history(user,id,query.month);}
}
