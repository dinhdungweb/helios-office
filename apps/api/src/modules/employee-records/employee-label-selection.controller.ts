import {Body,Controller,Get,Param,Put,UseGuards} from "@nestjs/common";
import {ArrayMaxSize,ArrayUnique,IsArray,IsInt,IsUUID,Min} from "class-validator";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EmployeeLabelsService} from "./employee-labels.service";
class LabelAssignDto{
 @IsInt() @Min(0) version!:number;
 @IsArray() @ArrayMaxSize(1000) @ArrayUnique() @IsUUID("4",{each:true}) labelIds!:string[];
}
@Controller("employees/:id/labels") @UseGuards(JwtAuthGuard)
export class EmployeeLabelSelectionController{
 constructor(private readonly labels:EmployeeLabelsService){}
 @Get() get(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string){return this.labels.selection(user,id);}
 @Put() assign(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:LabelAssignDto){return this.labels.assign(user,id,dto);}
}
