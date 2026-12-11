import {Body,Controller,Get,Param,Put,UseGuards} from "@nestjs/common";
import {ApiBearerAuth,ApiTags} from "@nestjs/swagger";
import type {AuthenticatedUser} from "../auth/auth.types";
import {CurrentUser} from "../auth/current-user.decorator";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {EmployeeCustomValuesDto} from "./employee-fields.dto";
import {EmployeeFieldsService} from "./employee-fields.service";

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller("employees/:id/custom-fields")
export class EmployeeCustomValuesController {
 constructor(private readonly fields:EmployeeFieldsService){}
 @Get() values(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string){return this.fields.values(user,id);}
 @Put() save(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:EmployeeCustomValuesDto){return this.fields.saveValues(user,id,dto);}
}
