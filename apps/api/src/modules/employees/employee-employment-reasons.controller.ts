import {Type} from "class-transformer";
import {REASON_HISTORY_ACTIONS,type ReasonHistoryQuery} from "./employment-reason-history";
import {Body,Controller,Delete,Get,Param,Patch,Post,Query,UseGuards} from "@nestjs/common";
import {ArrayMaxSize,IsIn,IsOptional,Matches,Max,IsArray,IsBoolean,IsInt,IsString,MaxLength,Min,MinLength,ValidateIf} from "class-validator";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {EmployeeEmploymentService} from "./employee-employment.service";
class EmploymentReasonCreateDto{
 @IsString() @MinLength(1) @MaxLength(200) name!:string;
 @ValidateIf((_,value)=>value!==undefined) @IsBoolean() active?:boolean;
 @ValidateIf((_,value)=>value!==undefined) @IsString() @MaxLength(20000) description?:string;
 @ValidateIf((_,value)=>value!==undefined) @IsArray() @ArrayMaxSize(200) @IsString({each:true}) @MinLength(1,{each:true}) @MaxLength(200,{each:true}) departmentIds?:string[];
 @ValidateIf((_,value)=>value!==undefined) @IsArray() @ArrayMaxSize(200) @IsString({each:true}) @MinLength(1,{each:true}) @MaxLength(200,{each:true}) positionIds?:string[];
 @ValidateIf((_,value)=>value!==undefined) @IsArray() @ArrayMaxSize(200) @IsString({each:true}) @MinLength(1,{each:true}) @MaxLength(200,{each:true}) accountIds?:string[];
}
class EmploymentReasonUpdateDto extends EmploymentReasonCreateDto{@IsInt() @Min(1) version!:number;}
class ReasonDeleteDto{@IsInt() @Min(1) version!:number;}
class ReasonHistoryDto{
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?:string;
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?:string;
 @IsOptional() @IsIn(REASON_HISTORY_ACTIONS) action?:ReasonHistoryQuery["action"];
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10000) page?:number;
}
@Controller("employee-employment-reasons") @UseGuards(JwtAuthGuard)
export class EmployeeEmploymentReasonsController{
 constructor(private readonly employment:EmployeeEmploymentService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser){return this.employment.reasons(user);}
 @Get("catalog") catalog(@CurrentUser() user:AuthenticatedUser){return this.employment.reasonCatalog(user);}
 @Get(":id/history") history(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Query() query:ReasonHistoryDto){return this.employment.reasonHistory(user,id,query);}
 @Delete(":id") remove(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:ReasonDeleteDto){return this.employment.removeReason(user,id,dto.version);}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:EmploymentReasonCreateDto){return this.employment.saveReason(user,dto);}
 @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:EmploymentReasonUpdateDto){return this.employment.saveReason(user,{...dto,id});}
}
