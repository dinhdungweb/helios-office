import {Body,Controller,Get,Param,Patch,Post,Put,UseGuards} from "@nestjs/common";
import {Type} from "class-transformer";
import {ArrayMaxSize,ArrayUnique,IsArray,IsBoolean,IsInt,IsOptional,IsString,IsUUID,Matches,MaxLength,Min,MinLength,ValidateNested} from "class-validator";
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
class LabelAssignDto{
 @IsInt() @Min(0) version!:number;
 @IsArray() @ArrayMaxSize(1000) @ArrayUnique() @IsUUID("4",{each:true}) labelIds!:string[];
}
@Controller("employee-labels") @UseGuards(JwtAuthGuard)
export class EmployeeLabelsController{
 constructor(private readonly labels:EmployeeLabelsService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser){return this.labels.list(user);}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:LabelCreateDto){return this.labels.create(user,dto);}
 @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:LabelUpdateDto){return this.labels.update(user,id,dto);}
 @Post("order") order(@CurrentUser() user:AuthenticatedUser,@Body() dto:LabelOrderDto){return this.labels.order(user,dto.items);}
}
@Controller("employees/:id/labels") @UseGuards(JwtAuthGuard)
export class EmployeeLabelSelectionController{
 constructor(private readonly labels:EmployeeLabelsService){}
 @Get() get(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string){return this.labels.selection(user,id);}
 @Put() assign(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:LabelAssignDto){return this.labels.assign(user,id,dto);}
}
