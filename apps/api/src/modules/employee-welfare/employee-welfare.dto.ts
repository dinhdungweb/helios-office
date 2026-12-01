import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsDateString, IsIn, IsInt, IsOptional, IsUUID, Matches, Max, Min } from "class-validator";

const paymentMethods = ["payroll", "one_time", "monthly", "workday"] as const;

export class AssignEmployeeWelfareDto {
  @ApiPropertyOptional({ format: "uuid" }) @IsOptional() @IsUUID()
  benefitId?: string;

  @ApiPropertyOptional({ format: "uuid" }) @IsOptional() @IsUUID()
  packageId?: string;

  @ApiProperty({ example: "2026-12-01" }) @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  effectiveDate!: string;

  @ApiPropertyOptional({ description: "Optional amount override for an individual benefit, in whole VND." })
  @IsOptional() @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER)
  amount?: number;

  @ApiPropertyOptional({ enum: paymentMethods }) @IsOptional() @IsIn(paymentMethods)
  paymentMethod?: (typeof paymentMethods)[number];
}
