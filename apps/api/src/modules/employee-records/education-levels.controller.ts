import {Body,Controller,Delete,Get,Param,Patch,Post,Query,UseGuards} from "@nestjs/common";
import {Type} from "class-transformer";
import {ArrayMaxSize,ArrayMinSize,IsArray,IsBoolean,IsInt,IsOptional,IsString,Max,MaxLength,Min,MinLength,ValidateNested} from "class-validator";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EducationLevelsService} from "./education-levels.service";
import {CatalogHistoryDto,CatalogImportDto} from "./certificate-types.controller";
class EducationLevelInputDto{@IsString() @MinLength(1) @MaxLength(200) name!:string;@IsInt() @Min(0) @Max(999999999) sortOrder!:number;}
class EducationLevelsCreateDto{@IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>EducationLevelInputDto) items!:EducationLevelInputDto[];}
class EducationLevelUpdateDto{
 @IsInt() @Min(1) version!:number;
 @IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?:string;
 @IsOptional() @IsInt() @Min(0) @Max(999999999) sortOrder?:number;
 @IsOptional() @IsBoolean() active?:boolean;
}
class EducationLevelDeleteDto{@IsInt() @Min(1) version!:number;}
@Controller("employee-education-levels") @UseGuards(JwtAuthGuard)
export class EducationLevelsController{
 constructor(private readonly levels:EducationLevelsService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser,@Query("includeInactive") inactive?:string){return this.levels.list(user,inactive==="true");}
 @Get("import-history") importHistory(@CurrentUser() user:AuthenticatedUser,@Query("job") job?:string){return this.levels.importHistory(user,job||undefined);}
 @Post("import") importLevels(@CurrentUser() user:AuthenticatedUser,@Body() dto:CatalogImportDto){return this.levels.importLevels(user,dto);}
 @Get(":id/history") history(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Query() query:CatalogHistoryDto){return this.levels.history(user,id,query);}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:EducationLevelsCreateDto){return this.levels.create(user,dto.items);}
 @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:EducationLevelUpdateDto){return this.levels.update(user,id,dto);}
 @Delete(":id") remove(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:EducationLevelDeleteDto){return this.levels.remove(user,id,dto.version);}
}
