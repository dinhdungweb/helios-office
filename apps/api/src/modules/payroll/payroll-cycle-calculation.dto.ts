import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsISO8601, IsObject, IsOptional, IsString, Matches, MaxLength, ValidateNested } from "class-validator";
import { PayrollPreviewSegmentDto } from "./payroll-template-preview.dto";

export class PayrollCycleCalculationSegmentDto extends PayrollPreviewSegmentDto {
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @IsOptional() @IsObject()
  formulaOverrides?: Record<string, string>;
}

export class RecalculatePayrollRowDto {
  @IsString() @Matches(/\S/) @MaxLength(100)
  employeeId!: string;

  @IsOptional() @IsISO8601()
  expectedRevision?: string;
}

export class PayrollCycleCalculationDto {
  @IsString() @Matches(/\S/) @MaxLength(100)
  employeeId!: string;

  @IsString() @Matches(/^[A-Z][A-Z0-9_]{0,39}$/)
  netKey!: string;

  @IsOptional() @IsString() @Matches(/^[A-Z][A-Z0-9_]{0,39}$/)
  grossKey?: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30)
  @ValidateNested({ each: true }) @Type(() => PayrollCycleCalculationSegmentDto)
  segments!: PayrollCycleCalculationSegmentDto[];

  @IsBoolean()
  save!: boolean;

  @IsOptional() @IsISO8601()
  expectedRevision?: string;
}
