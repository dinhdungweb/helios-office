import {Body,Controller,Delete,Get,Param,Patch,Post,Query,UseGuards} from "@nestjs/common";
import {ApiBearerAuth,ApiTags} from "@nestjs/swagger";
import type {AuthenticatedUser} from "../auth/auth.types";
import {CurrentUser} from "../auth/current-user.decorator";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {EmployeeFieldReferenceQueryDto,EmployeeFieldVersionDto,EmployeeFieldWriteDto} from "./employee-fields.dto";
import {EmployeeFieldsService} from "./employee-fields.service";

@ApiTags("employee-fields")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("employee-fields")
export class EmployeeFieldsController {
 constructor(private readonly fields:EmployeeFieldsService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser){return this.fields.list(user);}
 @Get("references") references(@CurrentUser() user:AuthenticatedUser,@Query() query:EmployeeFieldReferenceQueryDto){return this.fields.references(user,query);}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:EmployeeFieldWriteDto){return this.fields.create(user,dto);}
 @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:EmployeeFieldWriteDto){return this.fields.update(user,id,dto);}
 @Delete(":id") archive(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Query() query:EmployeeFieldVersionDto){return this.fields.archive(user,id,query.version);}
}
