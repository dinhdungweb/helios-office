import {Body,Controller,Get,Param,Post,UseGuards} from "@nestjs/common";
import {IsBoolean,IsIn,IsInt,IsOptional,IsString,IsUUID,Matches,MaxLength,Min,MinLength} from "class-validator";
import {EMPLOYMENT_STATUS_LABELS,type EmployeeEmploymentStatus} from "./employee-employment-timeline";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {EmployeeEmploymentService} from "./employee-employment.service";
class EmploymentWriteDto{
 @IsInt() @Min(0) version!:number;
 @IsIn(Object.keys(EMPLOYMENT_STATUS_LABELS)) status!:EmployeeEmploymentStatus;
 @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) startsOn!:string;
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) endsOn?:string|null;
 @IsOptional() @IsString() @MaxLength(2000) reasonText?:string|null;
 @IsOptional() @IsString() @MaxLength(1900) handoverNote?:string|null;
 @IsOptional() @IsUUID("4") reasonId?:string|null;
 @IsOptional() @IsIn(["NO","2","1"]) handoverStatus?:string|null;
 @IsOptional() @IsBoolean() blockAccount?:boolean;
}
class EmploymentCancelDto{@IsInt() @Min(1) version!:number;@IsString() @MinLength(1) @MaxLength(2000) reason!:string;}
@Controller("employees/:id/employment-statuses") @UseGuards(JwtAuthGuard)
export class EmployeeEmploymentController{
 constructor(private readonly employment:EmployeeEmploymentService){}
 @Get() read(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string){return this.employment.read(user,id);}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:EmploymentWriteDto){return this.employment.create(user,id,dto);}
 @Post(":eventId/cancel") cancel(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Param("eventId") eventId:string,@Body() dto:EmploymentCancelDto){return this.employment.cancel(user,id,eventId,dto);}
}
