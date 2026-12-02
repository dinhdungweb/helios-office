import { EmployeeRewardForm, EmployeeRewardPayment } from "@prisma/client";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsDateString, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export class CreateEmployeeRewardDto {
  @ApiProperty({ example: "KT-2026-001" })
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString() @IsNotEmpty() @MaxLength(80)
  decisionNumber!: string;

  @ApiProperty({ example: "2026-12-01" })
  @Matches(datePattern) @IsDateString({ strict: true })
  decisionDate!: string;

  @ApiProperty({ example: "2026-12-01" })
  @Matches(datePattern) @IsDateString({ strict: true })
  effectiveDate!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120)
  issuingAuthority?: string;

  @ApiProperty({ enum: EmployeeRewardForm }) @IsEnum(EmployeeRewardForm)
  form!: EmployeeRewardForm;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000)
  reason?: string;

  @ApiPropertyOptional({ description: "Whole VND." })
  @IsOptional() @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER)
  amount?: number;

  @ApiPropertyOptional({ enum: EmployeeRewardPayment }) @IsOptional() @IsEnum(EmployeeRewardPayment)
  payment?: EmployeeRewardPayment;
}
