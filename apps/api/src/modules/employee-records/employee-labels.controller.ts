import {Body,Controller,Delete,Get,Param,Patch,Post,Query,UseGuards} from "@nestjs/common";
import {Type} from "class-transformer";
import {ArrayMaxSize,IsArray,IsBoolean,IsIn,IsInt,IsOptional,IsString,IsUUID,Matches,Max,MaxLength,Min,MinLength,ValidateNested} from "class-validator";
import {REASON_HISTORY_ACTIONS,type ReasonHistoryQuery} from "../employees/employment-reason-history";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EmployeeLabelsService} from "./employee-labels.service";
class LabelCreateDto{
 @IsString() @MinLength(1) @MaxLength(200) name!:string;
 @IsString() @Matches(/^#(?:[\da-f]{3}|[\da-f]{6})$/i) color!:string;
}
class LabelUpdateDto{
 @IsInt() @Min(1) version!:number;
 @IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?:string;
 @IsOptional() @IsString() @Matches(/^#(?:[\da-f]{3}|[\da-f]{6})$/i) color?:string;
 @IsOptional() @IsBoolean() active?:boolean;
}
class LabelOrderItemDto{@IsUUID("4") id!:string;@IsInt() @Min(1) version!:number;}
class LabelOrderDto{@IsArray() @ArrayMaxSize(1000) @ValidateNested({each:true}) @Type(()=>LabelOrderItemDto) items!:LabelOrderItemDto[];}
class LabelDeleteDto{@IsInt() @Min(1) version!:number;}
class LabelHistoryDto{
 @IsOptional() @IsString() from?:string;
 @IsOptional() @IsString() to?:string;
 @IsOptional() @IsIn(REASON_HISTORY_ACTIONS) action?:ReasonHistoryQuery["action"];
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10000) page?:number;
}
@Controller("employee-labels") @UseGuards(JwtAuthGuard)
export class EmployeeLabelsController{
 constructor(private readonly labels:EmployeeLabelsService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser){return this.labels.list(user);}
 @Get("history") history(@CurrentUser() user:AuthenticatedUser,@Query() query:LabelHistoryDto){return this.labels.history(user,query);}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:LabelCreateDto){return this.labels.create(user,dto);}
 @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:LabelUpdateDto){return this.labels.update(user,id,dto);}
 @Post("order") order(@CurrentUser() user:AuthenticatedUser,@Body() dto:LabelOrderDto){return this.labels.order(user,dto.items);}
 @Delete(":id") remove(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:LabelDeleteDto){return this.labels.remove(user,id,dto.version);}
}
