import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
export class LeaveReportQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) month?: number;
  @IsOptional() @IsString() @MaxLength(24000) filter?: string;
  @IsOptional() @IsString() @MaxLength(80) sort?: string;
  @IsOptional() @IsIn(["asc", "desc"]) order?: "asc" | "desc";
}
export class LeaveManualRowDto {
  @IsOptional() @IsString() @MaxLength(100) id?: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
  @IsIn(["carryover", "annual", "seniority", "used", "advance"]) category!:
    | "carryover"
    | "annual"
    | "seniority"
    | "used"
    | "advance";
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(-365)
  @Max(365)
  amount!: number;
  @IsString() @MaxLength(1000) note!: string;
}
export class SaveLeaveManualDto {
  @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year!: number;
  @IsString() @MaxLength(100) revision!: string;
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LeaveManualRowDto)
  rows!: LeaveManualRowDto[];
}

export class LeaveHistoryQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page?: number;
}
