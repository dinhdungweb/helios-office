import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf, ValidateNested } from "class-validator";
import { CreateSalaryProfileDto, SalaryLineDto } from "../salary-profiles/salary-profiles.dto";
import { TERMINATION_REASONS } from "./contract-rules";

// CT-02 → CT-08 (Phase 4 task 5).
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = { message: "Ngày không hợp lệ (YYYY-MM-DD)." };

export class ContractTypeDto {
  @ApiProperty({ example: "Hợp đồng xác định thời hạn" }) @IsString() @MinLength(2) @MaxLength(200) name!: string;
  @ApiPropertyOptional({ example: "fixed_term" }) @IsOptional() @Matches(/^[a-z][a-z0-9_]{1,49}$/, { message: "Mã chỉ gồm chữ thường không dấu, số và dấu gạch dưới." }) code?: string;
  @ApiPropertyOptional({ example: 12, description: "Suggests the end date; empty = open ended." }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(120) durationMonths?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isProbation?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
}

export class UpdateContractTypeDto extends PartialType(ContractTypeDto) {
  @ApiPropertyOptional({ enum: ["active", "archived"] }) @IsOptional() @IsIn(["active", "archived"]) status?: "active" | "archived";
}

// Work terms written on a contract or changed by an appendix.
export class ContractTermsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() positionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() jobTitleId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() workplaceId?: string;
  @ApiPropertyOptional({ example: "fulltime" }) @IsOptional() @IsString() @MaxLength(100) workMode?: string;
  @ApiPropertyOptional({ example: "08:00 – 17:30, thứ 2 – thứ 6" }) @IsOptional() @IsString() @MaxLength(200) workingHours?: string;
}

// A grade and level must be supplied together. Names, codes and position are
// derived from the locked catalogue row, never supplied by the contract form.
class ContractSalaryLineDto extends SalaryLineDto {
  @ApiPropertyOptional()
  @ValidateIf((line, value) => value !== undefined || line.gradeLevel !== undefined)
  @Matches(/^[\w-]{1,128}$/)
  gradeId?: string;

  @ApiPropertyOptional()
  @ValidateIf((line, value) => value !== undefined || line.gradeId !== undefined)
  @IsInt() @Min(1) @Max(999)
  gradeLevel?: number;
}

class ContractSalaryProfileDto extends OmitType(CreateSalaryProfileDto, ["lines", "effectiveFrom"] as const) {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) previousPeriodId?: string;

  @ApiProperty({ example: "2026-12-01" })
  @Matches(DATE, DATE_MESSAGE)
  @IsISO8601({ strict: true }, DATE_MESSAGE)
  effectiveFrom!: string;

  @ApiProperty({ type: [ContractSalaryLineDto] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @IsObject({ each: true })
  @Type(() => ContractSalaryLineDto) @ValidateNested({ each: true })
  lines!: ContractSalaryLineDto[];
}

export class ContractCommentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[\w-]+$/) @MaxLength(128) parentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/\S/) @MaxLength(4000) body?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50000) bodyHtml?: string;
}

export class CreateContractDto extends ContractTermsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) jobLevelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) authorizationNumber?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Z]{3}$/) currencyCode?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^(?!0+(?:\.0+)?$)\d{1,12}(?:\.\d{1,8})?$/) exchangeRate?: string;
  @ApiProperty() @IsString() employeeId!: string;
  @ApiProperty() @IsString() contractTypeId!: string;
  @ApiPropertyOptional({ example: "HĐ-2026-0001", description: "Generated when left out." }) @IsOptional() @IsString() @MinLength(2) @MaxLength(60) code?: string;
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE, DATE_MESSAGE) @IsISO8601({strict:true}, DATE_MESSAGE) startDate!: string;
  @ApiPropertyOptional({ example: "2027-11-30", description: "Left out: from the type's duration, or open ended." }) @IsOptional() @Matches(DATE, DATE_MESSAGE) @IsISO8601({strict:true}, DATE_MESSAGE) endDate?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE, DATE_MESSAGE) @IsISO8601({strict:true}, DATE_MESSAGE) signedDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() signerId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) note?: string;
  // CT-09: salary groups of the form; each becomes a salary profile row (sourceType contract). Needs
  // permission.salary.manage. Without them, the contract records the salary in force on its start.
  @ApiPropertyOptional({ type: [ContractSalaryProfileDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique((period: ContractSalaryProfileDto) => period?.effectiveFrom, { message: "Các nhóm lương không được trùng ngày áp dụng." })
  @ValidateNested({ each: true })
  @IsObject({ each: true })
  @Type(() => ContractSalaryProfileDto)
  salaryProfiles?: ContractSalaryProfileDto[];
}

// A correction adds a version. Never rewrite the original employee or salary history.
export class UpdateContractDto extends PartialType(OmitType(CreateContractDto, ["employeeId"] as const)) {}

// CT-05: a new contract replacing this one from startDate (this one ends the day before).
export class RenewContractDto extends OmitType(CreateContractDto, ["employeeId"] as const) {}

export class TerminateContractDto {
  @ApiProperty({ example: "2026-12-31", description: "Last day the contract applies." }) @Matches(DATE, DATE_MESSAGE) terminatedAt!: string;
  @ApiProperty({ enum: TERMINATION_REASONS }) @IsIn(TERMINATION_REASONS) reason!: (typeof TERMINATION_REASONS)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

class AppendixTermsDto extends ContractTermsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) jobLevelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) signerId?: string;
}

export class TerminateAppendixDto {
  @ApiProperty() @Matches(DATE, DATE_MESSAGE) @IsISO8601({ strict: true }, DATE_MESSAGE) terminatedAt!: string;
  @ApiProperty({ enum: TERMINATION_REASONS }) @IsIn(TERMINATION_REASONS) reason!: (typeof TERMINATION_REASONS)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) resignationId?: string;
}

export class RenderAppendixDto {
  @ApiProperty() @IsString() @Matches(/^[\w-]+$/) @MaxLength(80) templateId!: string;
  @ApiProperty() @IsIn(["word","pdf","preview"]) format!: "word" | "pdf" | "preview";
}

export class CreateContractAppendixDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40000) noteHtml?: string;
  @ApiPropertyOptional({ description: "Generated (<contract code>_PL01) when left out." }) @IsOptional() @IsString() @MinLength(2) @MaxLength(80) code?: string;
  @ApiProperty({ example: "2027-01-01" }) @Matches(DATE, DATE_MESSAGE) @IsISO8601({ strict: true }, DATE_MESSAGE) effectiveFrom!: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE, DATE_MESSAGE) @IsISO8601({ strict: true }, DATE_MESSAGE) effectiveTo?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE, DATE_MESSAGE) @IsISO8601({ strict: true }, DATE_MESSAGE) signedDate?: string;
  @ApiPropertyOptional({ type: AppendixTermsDto }) @IsOptional() @ValidateNested() @Type(() => AppendixTermsDto) changes?: AppendixTermsDto;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) note?: string;
  @ApiPropertyOptional({ type: [ContractSalaryProfileDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ArrayUnique((period: ContractSalaryProfileDto) => period?.effectiveFrom, { message: "Các nhóm lương không được trùng ngày áp dụng." })
  @ValidateNested({ each: true })
  @IsObject({ each: true })
  @Type(() => ContractSalaryProfileDto)
  salaryProfiles?: ContractSalaryProfileDto[];
  // A new salary from effectiveFrom (salary profile row, sourceType appendix). Needs permission.salary.manage.
  @ApiPropertyOptional({ type: CreateSalaryProfileDto }) @IsOptional() @ValidateNested() @Type(() => CreateSalaryProfileDto) salary?: CreateSalaryProfileDto;
}

// The salary of an appendix is history: it cannot be edited, only followed by another appendix.
export class UpdateContractAppendixDto extends PartialType(OmitType(CreateContractAppendixDto, ["salary","salaryProfiles"] as const)) {}

export class ContractListQueryDto {
  @ApiPropertyOptional({ enum: ["not_started", "active", "expired", "superseded", "terminated"] }) @IsOptional() @IsIn(["not_started", "active", "expired", "superseded", "terminated"]) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() employeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) q?: string;
}

export class DeleteContractDto {
  @ApiProperty()
  @IsISO8601({ strict: true })
  updatedAt!: string;
}

export class ContractEditorQuery {
  @IsString() @Matches(/^(create|(edit|renew):[\w-]{1,100})$/) slot!: string;
}
export class ContractEditorInput extends ContractEditorQuery {
  @IsString() @MinLength(1) @MaxLength(100) employeeId!: string;
  @IsOptional() @IsISO8601() sourceVersion?: string;
  @IsOptional() @IsISO8601() version?: string;
  @IsString() @MaxLength(60000) content!: string;
}
export class ContractColumnQuery {
  @IsArray() @ArrayMaxSize(250) @IsString({each:true}) @MaxLength(100,{each:true}) ids!: string[];
}
