import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested } from "class-validator";
import type { Prisma } from "@prisma/client";

// Versioned defaults: changing a template never rewrites an existing cycle.
export class PayrollTemplateScheduleDto {
  @IsIn(["none", "last_day", "day"]) mode!: "none" | "last_day" | "day";
  @ValidateIf((row: PayrollTemplateScheduleDto) => row.mode === "day") @IsInt() @Min(1) @Max(31) day?: number;
  @IsIn(["current", "previous"]) month!: "current" | "previous";
}
export class PayrollViewerSubjectDto {
  @IsIn(["employee", "department", "position", "jobTitle", "permissionGroup"]) type!: "employee" | "department" | "position" | "jobTitle" | "permissionGroup";
  @IsString() @Matches(/\S/) @MaxLength(80) id!: string;
}
export class PayrollViewerRuleDto {
  @IsArray() @ArrayMaxSize(100) @ArrayUnique((row: PayrollViewerSubjectDto) => `${row.type}:${row.id}`)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => PayrollViewerSubjectDto) subjects!: PayrollViewerSubjectDto[];
  @IsIn(["all", "company", "branch", "department"]) scope!: "all" | "company" | "branch" | "department";
}
export class PayrollTemplateDefaultsDto {
  @IsString() @Matches(/^[A-Z_][A-Z0-9_]{0,63}$/) keyword!: string;
  @IsIn(["manual", "attendance"]) source!: "manual" | "attendance";
  @IsOptional() @IsUUID() attendanceTemplateId?: string|null;
  @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true }) departmentIds!: string[];
  @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true }) positionIds!: string[];
  @IsArray() @ArrayMaxSize(20) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true }) managerIds!: string[];
  @IsArray() @ArrayMaxSize(50) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true }) followerIds!: string[];
  @IsBoolean() showPayslip!: boolean;
  @IsString() @MaxLength(2000) description!: string;
  @IsOptional() @IsIn(["day_work", "piecework"]) payrollMethod?: "day_work" | "piecework";
  @IsOptional() @IsBoolean() linkSummary?: boolean;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => PayrollTemplateScheduleDto) autoCreate?: PayrollTemplateScheduleDto;
  @IsOptional() @IsArray() @ArrayMaxSize(30) @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => PayrollViewerRuleDto)
  viewerRules?: PayrollViewerRuleDto[];
}

export function templateDefaults(value: Prisma.JsonValue | null | undefined): PayrollTemplateDefaultsDto | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as unknown as PayrollTemplateDefaultsDto : null;
}

export function templateOutputColumns(columns: { key: string; inputType?: string }[]) {
  // These are reserved, explicitly named output columns, not guesses based on titles/order.
  const numeric = new Set(columns.filter(column => column.inputType !== "text").map(column => column.key));
  return numeric.has("THUC_LINH") ? { netKey: "THUC_LINH", grossKey: numeric.has("TONG_THUNHAP") ? "TONG_THUNHAP" : null } : undefined;
}
