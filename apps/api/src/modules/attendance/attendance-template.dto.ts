import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from "class-validator";
import { ListQueryDto } from "../../common/pagination/list-query";
export class AttendanceTemplateQueryDto extends ListQueryDto {
  @IsOptional() @IsIn(["active","inactive","all"]) status?: "active"|"inactive"|"all";
}
export class AttendanceTemplateReportDto extends ListQueryDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month!: string;
}
export class AttendanceTemplateDto {
  @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @IsBoolean() active!: boolean;
  @IsInt() @Min(1) @Max(31) fromDay!: number;
  @IsInt() @Min(1) @Max(31) toDay!: number;
  @IsBoolean() endNextMonth!: boolean;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) effectiveFrom!: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) effectiveTo?: string|null;
  @IsIn(["list","criteria"]) subjectMode!: "list"|"criteria";
  @IsIn(["and","or"]) matchMode!: "and"|"or";
  @IsArray() @ArrayMaxSize(5000) @IsString({each:true}) employeeIds!: string[];
  @IsArray() @ArrayMaxSize(500) @IsString({each:true}) departmentIds!: string[];
  @IsArray() @ArrayMaxSize(500) @IsString({each:true}) positionIds!: string[];
  @IsArray() @ArrayMaxSize(500) @IsString({each:true}) jobTitleIds!: string[];
  @IsArray() @ArrayMaxSize(500) @IsString({each:true}) viewerIds!: string[];
  @IsString() @MaxLength(500) mealShiftFormula!: string;
  @IsString() @MaxLength(500) mealOvertimeFormula!: string;
  @IsString() @MaxLength(4000) description!: string;
}
