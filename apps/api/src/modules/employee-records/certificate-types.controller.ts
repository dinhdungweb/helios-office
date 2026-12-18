import {Body,Controller,Delete,Get,Param,Patch,Post,Query,UseGuards} from "@nestjs/common";
import {Type} from "class-transformer";
import {ArrayMaxSize,ArrayMinSize,IsArray,IsBoolean,IsIn,IsInt,IsOptional,IsString,Matches,Max,MaxLength,Min,MinLength,ValidateIf,ValidateNested} from "class-validator";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {CertificateTypesService} from "./certificate-types.service";
import {CATALOG_HISTORY_ACTIONS,type CatalogHistoryQuery} from "./personnel-catalog";
// One name from the profile picker, or Trial's Tạo mới form with several rows.
class CertificateTypeCreateDto{
 @ValidateIf(dto=>dto.items===undefined) @IsString() @MinLength(1) @MaxLength(200) name?:string;
 @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsString({each:true}) @MinLength(1,{each:true}) @MaxLength(200,{each:true}) items?:string[];
}
class CertificateTypeUpdateDto{@IsInt() @Min(1) version!:number;@IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?:string;@IsOptional() @IsBoolean() active?:boolean;}
class CertificateTypeDeleteDto{@IsInt() @Min(1) version!:number;}
class CatalogHistoryDto{
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?:string;
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?:string;
 @IsOptional() @IsIn(CATALOG_HISTORY_ACTIONS) action?:CatalogHistoryQuery["action"];
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10000) page?:number;
}
class CatalogImportRowDto{@IsArray() @ArrayMaxSize(3) @IsString({each:true}) @MaxLength(500,{each:true}) cells!:string[];}
class CatalogImportDto{
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(3) @IsInt({each:true}) @Min(0,{each:true}) @Max(2,{each:true}) fields!:number[];
 @IsArray() @ArrayMaxSize(3) @IsString({each:true}) @Matches(/^[A-Z]{1,3}$/,{each:true}) columns!:string[];
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>CatalogImportRowDto) rows!:CatalogImportRowDto[];
}
@Controller("employee-certificate-types")
@UseGuards(JwtAuthGuard)
export class CertificateTypesController{
 constructor(private readonly types:CertificateTypesService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser,@Query("includeInactive") inactive?:string){return this.types.list(user,inactive==="true");}
 @Get("import-history") importHistory(@CurrentUser() user:AuthenticatedUser,@Query("job") job?:string){return this.types.importHistory(user,job||undefined);}
 @Post("import") importTypes(@CurrentUser() user:AuthenticatedUser,@Body() dto:CatalogImportDto){return this.types.importTypes(user,dto);}
 @Get(":id/history") history(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Query() query:CatalogHistoryDto){return this.types.history(user,id,query);}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:CertificateTypeCreateDto){return dto.items?this.types.createMany(user,dto.items):this.types.create(user,dto.name!);}
 @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:CertificateTypeUpdateDto){return this.types.update(user,id,dto);}
 @Delete(":id") remove(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:CertificateTypeDeleteDto){return this.types.remove(user,id,dto.version);}
}

export { CatalogHistoryDto, CatalogImportRowDto, CatalogImportDto };
