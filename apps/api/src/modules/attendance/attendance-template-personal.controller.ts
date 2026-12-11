import {Controller,Get,Param,ParseUUIDPipe,Query,UseGuards} from "@nestjs/common";
import {ApiBearerAuth,ApiTags} from "@nestjs/swagger";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {AttendanceTemplateReportDto} from "./attendance-template.dto";
import {AttendanceTemplatePersonalService} from "./attendance-template-personal.service";
@ApiTags("attendance")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("attendance-template-personal")
export class AttendanceTemplatePersonalController{
 constructor(private readonly service:AttendanceTemplatePersonalService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser,@Query() query:AttendanceTemplateReportDto){return this.service.list(user,query.month);}
 @Get(":id") report(@CurrentUser() user:AuthenticatedUser,@Param("id",ParseUUIDPipe) id:string,@Query() query:AttendanceTemplateReportDto){return this.service.report(user,id,query.month);}
}
