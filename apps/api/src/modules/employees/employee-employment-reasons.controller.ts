import {Body,Controller,Get,Param,Patch,Post,UseGuards} from "@nestjs/common";
import {IsBoolean,IsInt,IsOptional,IsString,MaxLength,Min,MinLength} from "class-validator";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {EmployeeEmploymentService} from "./employee-employment.service";
class EmploymentReasonCreateDto{@IsString() @MinLength(1) @MaxLength(200) name!:string;}
class EmploymentReasonUpdateDto extends EmploymentReasonCreateDto{@IsInt() @Min(1) version!:number;@IsOptional() @IsBoolean() active?:boolean;}
@Controller("employee-employment-reasons") @UseGuards(JwtAuthGuard)
export class EmployeeEmploymentReasonsController{
 constructor(private readonly employment:EmployeeEmploymentService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser){return this.employment.reasons(user);}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:EmploymentReasonCreateDto){return this.employment.saveReason(user,dto);}
 @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:EmploymentReasonUpdateDto){return this.employment.saveReason(user,{...dto,id});}
}
