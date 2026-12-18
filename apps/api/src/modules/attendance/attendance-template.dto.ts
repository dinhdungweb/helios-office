import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested, IsUUID, ArrayMinSize } from "class-validator";
import { ATTENDANCE_EXPRESSION_LIMIT } from "./attendance-template-expression";
import {Type} from "class-transformer";
import {ATTENDANCE_TEMPLATE_COLUMNS} from "./attendance-template-columns";
import { ListQueryDto } from "../../common/pagination/list-query";
import {TEMPLATE_FILTER_FIELDS,TEMPLATE_FILTER_OPERATORS,type TemplateFilterField,type TemplateFilterOperator} from "./attendance-template-filters";
import {TEMPLATE_STANDARD_MODES} from "./attendance-template-standards";
import {TEMPLATE_SPLIT_MODES,type TemplateSplitMode} from "./attendance-template-segments";
export class AttendanceTemplateQueryDto extends ListQueryDto {
  @IsOptional() @IsString() @MaxLength(20000) filter?: string;
  @IsOptional() @IsIn(["active","inactive","all"]) status?: "active"|"inactive"|"all";
  @IsOptional() @IsIn(["list","criteria"]) subjectMode?: "list"|"criteria";
}
export class AttendanceTemplateNavigationDto {
  @Matches(/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/) month!: string;
}

export class AttendanceTemplateReportDto extends ListQueryDto {
  @IsOptional() @IsIn(["1"]) shared?: "1";
  @IsOptional() @IsString() @MaxLength(150) departmentId?: string;
  @IsOptional() @IsString() @MaxLength(150) positionId?: string;
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month!: string;
  // AT-57: custom tab filter (see attendance-tab-filter.ts).
  @IsOptional() @IsString() @MaxLength(20000) filter?: string;
}
export class AttendanceTemplateRecalculateDto {
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/) month!:string;
  @IsIn(["all","missing"]) mode!:"all"|"missing";
}
export class AttendanceTemplatePeriodDto {
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/) month!:string;
  @IsIn(["lock","unlock","requests_lock","requests_unlock"]) action!:"lock"|"unlock"|"requests_lock"|"requests_unlock";
  @IsOptional() @IsString() @MaxLength(1000) reason?:string;
}
export class AttendanceTemplateViewerDto {
  @IsString() @MinLength(1) employeeId!:string;
  @IsIn(["all","company","branch","department",""]) mode!:"all"|"company"|"branch"|"department"|"";
}
export class AttendanceTemplateStatusDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsUUID("4",{each:true}) ids!:string[];
  @IsBoolean() active!:boolean;
}
export class AttendanceTemplateFormulaDto {
  @IsIn(["SHIFTS","DATES","OVERTIMES","MEETINGS","MISSIONS","CHECKINOUTS","MONTH"]) scope!:"SHIFTS"|"DATES"|"OVERTIMES"|"MEETINGS"|"MISSIONS"|"CHECKINOUTS"|"MONTH";
  @IsIn(["formula","column","constant"]) kind!:"formula"|"column"|"constant";
  @Matches(/^[A-Z][A-Z0-9_]{0,39}$/) key!:string;
  @IsString() @MinLength(1) @MaxLength(200) label!:string;
  @IsString() @MinLength(1) @MaxLength(ATTENDANCE_EXPRESSION_LIMIT+1) expression!:string;
  @IsIn(["number","text"]) result!:"number"|"text";
  @IsBoolean() personal!:boolean;
  @IsBoolean() company!:boolean;
  @IsString() @MaxLength(1000) description!:string;
  @IsOptional() @IsString() @MaxLength(200) displayLabel?:string;
}
export class AttendanceTemplateStandardDto {
  @IsIn(TEMPLATE_STANDARD_MODES) mode!:(typeof TEMPLATE_STANDARD_MODES)[number];
  @IsString() @MaxLength(501) expression!:string;
  @IsArray() @ArrayMaxSize(500) @IsString({each:true}) departmentIds!:string[];
  @IsArray() @ArrayMaxSize(500) @IsString({each:true}) positionIds!:string[];
}
export class AttendanceTemplateConditionDto {
  @IsIn(Object.keys(TEMPLATE_FILTER_FIELDS)) field!:TemplateFilterField;
  @IsIn(TEMPLATE_FILTER_OPERATORS) operator!:TemplateFilterOperator;
  @IsArray() @ArrayMaxSize(500) @IsString({each:true}) @MaxLength(200,{each:true}) ids!:string[];
}
export class AttendanceTemplateConditionGroupDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ValidateNested({each:true}) @Type(()=>AttendanceTemplateConditionDto) conditions!:AttendanceTemplateConditionDto[];
}
export class AttendanceTemplatePeoplePreviewDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({each:true}) @Type(()=>AttendanceTemplateConditionGroupDto) criteriaGroups!:AttendanceTemplateConditionGroupDto[];
  @IsOptional() @IsBoolean() includeSecondary?:boolean;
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
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsIn(ATTENDANCE_TEMPLATE_COLUMNS.map(x=>x.key),{each:true}) displayColumns?:string[];
  @IsOptional() @IsArray() @ArrayMaxSize(500) @ValidateNested({each:true}) @Type(()=>AttendanceTemplateViewerDto) viewerRules?:AttendanceTemplateViewerDto[];
  @IsOptional() @IsBoolean() includeSecondary?:boolean;
  @IsOptional() @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/) calculationFrom?:string|null;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>AttendanceTemplateFormulaDto) formulaRows?:AttendanceTemplateFormulaDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @ValidateNested({each:true}) @Type(()=>AttendanceTemplateStandardDto) standardRules?:AttendanceTemplateStandardDto[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({each:true}) @Type(()=>AttendanceTemplateConditionGroupDto) criteriaGroups?:AttendanceTemplateConditionGroupDto[];
  @IsOptional() @IsIn(["default","none",...TEMPLATE_SPLIT_MODES]) splitMode?:string;
  @IsOptional() @IsArray() @ArrayMaxSize(8) @IsIn(TEMPLATE_SPLIT_MODES,{each:true}) splitModes?:TemplateSplitMode[];
  @IsOptional() @IsIn([0,0.125,0.25,0.5,1]) roundingStep?:number;
  @IsOptional() @IsIn(["default","work_total","work_shift","hours_total","hours_shift"]) displayMode?:string;
  @IsOptional() @IsIn(["default","standard","weekly","hazardous"]) overtimeDailyLimit?:string;
  @IsOptional() @IsIn([200,300]) overtimeAnnualLimit?:number|null;
  @IsOptional() @IsString() @MaxLength(4000) reportNote?:string;
  @IsString() @MaxLength(500) mealShiftFormula!: string;
  @IsString() @MaxLength(500) mealOvertimeFormula!: string;
  @IsString() @MaxLength(4000) description!: string;
}
