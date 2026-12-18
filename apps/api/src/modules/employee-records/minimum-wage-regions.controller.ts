import {Body,Controller,Delete,Get,Param,Patch,Post,Query,UseGuards} from "@nestjs/common";
import {Type} from "class-transformer";
import {ArrayMaxSize,ArrayMinSize,IsArray,IsBoolean,IsIn,IsInt,IsOptional,IsString,Matches,Max,MaxLength,Min,MinLength,ValidateNested} from "class-validator";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {MinimumWageRegionsService} from "./minimum-wage-regions.service";
import {REGION_HISTORY_ACTIONS,type RegionHistoryQuery} from "./minimum-wage-region-history";
class RegionHistoryDto{
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?:string;
 @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?:string;
 @IsOptional() @IsIn(REGION_HISTORY_ACTIONS) action?:RegionHistoryQuery["action"];
 @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10000) page?:number;
}
class RegionInputDto{
 @IsString() @MinLength(1) @MaxLength(200) name!:string;
 @IsString() @Matches(/^\d{1,18}(?:\.\d{1,2})?$/) amount!:string;
}
class RegionsCreateDto{@IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>RegionInputDto) items!:RegionInputDto[];}
class RegionDeleteDto{@IsInt() @Min(1) version!:number;}
class RegionImportRowDto{@IsArray() @ArrayMaxSize(3) @IsString({each:true}) @MaxLength(500,{each:true}) cells!:string[];}
class RegionImportDto{
 @IsArray() @ArrayMinSize(2) @ArrayMaxSize(3) @IsInt({each:true}) @Min(0,{each:true}) @Max(2,{each:true}) fields!:number[];
 @IsArray() @ArrayMaxSize(3) @IsString({each:true}) @Matches(/^[A-Z]{1,3}$/,{each:true}) columns!:string[];
 @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>RegionImportRowDto) rows!:RegionImportRowDto[];
}
class RegionUpdateDto{
 @IsInt() @Min(1) version!:number;
 @IsOptional() @IsString() @MinLength(1) @MaxLength(200) name?:string;
 @IsOptional() @IsString() @Matches(/^\d{1,18}(?:\.\d{1,2})?$/) amount?:string;
 @IsOptional() @IsBoolean() active?:boolean;
}
@Controller("employee-minimum-wage-regions") @UseGuards(JwtAuthGuard)
export class MinimumWageRegionsController{
 constructor(private readonly regions:MinimumWageRegionsService){}
 @Get() list(@CurrentUser() user:AuthenticatedUser){return this.regions.list(user);}
 @Get("import-history") importHistory(@CurrentUser() user:AuthenticatedUser,@Query("job") job?:string){return this.regions.importHistory(user,job||undefined);}
 @Post("import") importRegions(@CurrentUser() user:AuthenticatedUser,@Body() dto:RegionImportDto){return this.regions.importRegions(user,dto);}
 @Get(":id/history") history(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Query() query:RegionHistoryDto){return this.regions.history(user,id,query);}
 @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:RegionsCreateDto){return this.regions.create(user,dto.items);}
 @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:RegionUpdateDto){return this.regions.update(user,id,dto);}
 @Delete(":id") remove(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:RegionDeleteDto){return this.regions.remove(user,id,dto.version);}
}
