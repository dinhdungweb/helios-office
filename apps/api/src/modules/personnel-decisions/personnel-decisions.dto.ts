import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";

// HR-19 (Phase 4 task 7): decisions that change a person's work terms or salary, approved through
// the approval engine (request type personnel_decision), like 1Office's "Quyết định".
export const DECISION_KINDS = ["transfer", "appointment", "dismissal", "salary_adjustment"] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];

export const DECISION_KIND_LABEL: Record<DecisionKind, string> = {
  transfer: "Quyết định điều chuyển",
  appointment: "Quyết định bổ nhiệm",
  dismissal: "Quyết định miễn nhiệm",
  salary_adjustment: "Quyết định điều chỉnh lương"
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MESSAGE = { message: "Ngày không hợp lệ (YYYY-MM-DD)." };

export class DecisionSalaryLineDto {
  @ApiProperty() @IsString() componentId!: string;
  @ApiProperty({ example: 18000000 }) @Type(() => Number) @IsInt() @Min(0) @Max(999_999_999_999) amount!: number;
}

export class DecisionSalaryDto {
  @ApiProperty({ type: [DecisionSalaryLineDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => DecisionSalaryLineDto) lines!: DecisionSalaryLineDto[];
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(999_999_999_999) insuranceSalary?: number;
}

export class DecisionItemDto {
  @ApiProperty() @IsString() employeeId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() positionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() jobTitleId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() managerId?: string;
  @ApiPropertyOptional({ type: DecisionSalaryDto, description: "New salary from the effective date (salary adjustment)." })
  @IsOptional()
  @ValidateNested()
  @Type(() => DecisionSalaryDto)
  salary?: DecisionSalaryDto;
}

export class CreatePersonnelDecisionDto {
  @ApiProperty({ enum: DECISION_KINDS }) @IsIn(DECISION_KINDS) kind!: DecisionKind;
  @ApiPropertyOptional({ example: "QĐ-2026-001", description: "Số quyết định; generated when left out." }) @IsOptional() @IsString() @MinLength(2) @MaxLength(60) number?: string;
  @ApiProperty({ example: "2026-11-30" }) @Matches(DATE, DATE_MESSAGE) decidedDate!: string;
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE, DATE_MESSAGE) effectiveDate!: string;
  @ApiPropertyOptional({ example: "Giám đốc", description: "Cấp ra quyết định." }) @IsOptional() @IsString() @MaxLength(200) issuer?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) note?: string;
  @ApiProperty({ type: [DecisionItemDto] }) @IsArray() @ArrayMinSize(1, { message: "Thêm ít nhất một nhân viên." }) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => DecisionItemDto) items!: DecisionItemDto[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) followerIds?: string[];
}

export class DecisionListQueryDto {
  @ApiPropertyOptional({ enum: ["pending", "approved", "rejected", "all"] }) @IsOptional() @IsIn(["pending", "approved", "rejected", "all"]) status?: "pending" | "approved" | "rejected" | "all";
}
