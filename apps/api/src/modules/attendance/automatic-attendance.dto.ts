import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, IsNotEmpty, IsUUID, IsIn, MaxLength, Matches, ValidateNested } from "class-validator";
import { ListQueryDto } from "../../common/pagination/list-query";

export class AutomaticAttendanceQueryDto extends ListQueryDto {
  @IsOptional() @IsUUID("4") ruleId?: string;
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(160) departmentId?: string;
  @IsOptional() @IsString() @MaxLength(160) jobTitleId?:string;
  @IsOptional() @IsIn(["and","or"]) match?: "and"|"or";
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string;
  @IsOptional() @IsString() @MaxLength(20000) criteria?: string;
  // AT-57: custom tab filter (see attendance-tab-filter.ts, AUTOMATIC_TAB_FIELDS).
  @IsOptional() @IsString() @MaxLength(20000) filter?: string;
}

export class AutomaticAttendanceDatesDto {
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate?: string | null;
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate?: string | null;
}

export class AutomaticAttendanceRowDto extends AutomaticAttendanceDatesDto {
  @IsString() @IsNotEmpty() @MaxLength(160) employeeId!: string;
}
export class AutomaticImportLineDto {
  @IsString() @MaxLength(160) code!: string;
  @IsOptional() @IsString() @MaxLength(32) startDate?: string;
  @IsOptional() @IsString() @MaxLength(32) endDate?: string;
}
export class AutomaticImportDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true })
  @Type(() => AutomaticImportLineDto) rows!: AutomaticImportLineDto[];
}

export class AutomaticAttendanceCreateDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true })
  @Type(() => AutomaticAttendanceRowDto) rows!: AutomaticAttendanceRowDto[];
}

export class AutomaticAttendanceDeleteDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsUUID("4",{each:true}) ids!:string[];
}
