import {Body,Controller,Get,Param,Patch,Post,Query,UseGuards} from "@nestjs/common";
import {IsBoolean,IsInt,IsOptional,IsString,MaxLength,Min,MinLength} from "class-validator";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {CertificateTypesService} from "./certificate-types.service";
class CertificateTypeCreateDto{@IsString() @MinLength(1) @MaxLength(200) name!:string;}
class CertificateTypeUpdateDto{@IsInt() @Min(1) version!:number;@IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?:string;@IsOptional() @IsBoolean() active?:boolean;}
@Controller("employee-certificate-types")
@UseGuards(JwtAuthGuard)
export class CertificateTypesController{
 constructor(private readonly types:CertificateTypesService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser,@Query("includeInactive") inactive?:string){return this.types.list(user,inactive==="true");}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:CertificateTypeCreateDto){return this.types.create(user,dto.name);}
 @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:CertificateTypeUpdateDto){return this.types.update(user,id,dto);}
}
