import { applyDecorators } from "@nestjs/common";
import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { REASON_HISTORY_ACTIONS, type ReasonHistoryQuery } from "../employees/employment-reason-history";
import { ListQueryDto } from "../../common/pagination/list-query";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const IdList = () => applyDecorators(ApiPropertyOptional({ type: [String] }), IsOptional(), IsArray(), ArrayUnique(), ArrayMaxSize(200), IsString({ each: true }));
const MaxDays = () => applyDecorators(ApiPropertyOptional({ nullable: true }), IsOptional(), IsNumber({ maxDecimalPlaces: 2 }), Min(0.01), Max(366));
const TIME = /^\d{2}:\d{2}$/;

export class CreateLeaveTypeDto {
  @ApiPropertyOptional({ example: "study", description: "Stable identifier. Made from the symbol when omitted." })
  @IsOptional()
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{1,39}$/, { message: "Mã chỉ gồm chữ thường, số và dấu gạch dưới." })
  code?: string;

  @ApiProperty({ example: "Nghỉ đi học" })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name!: string;

  // Commas, colons and braces separate signs in LEAVE_SIGN and LEAVE_DATA.
  @ApiProperty({ example: "NB" })
  @Transform(({ value }) => (typeof value === "string" ? value.normalize("NFC").trim() : value))
  @IsString()
  @MaxLength(20, { message: "Ký hiệu tối đa 20 ký tự." })
  @Matches(/^[\p{L}\p{N}][\p{L}\p{N} ._/+-]*$/u, { message: "Ký hiệu bắt đầu bằng chữ hoặc số, và chỉ gồm chữ, số, dấu cách hoặc . _ / + -" })
  symbol!: string;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() paid?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() deductsBalance?: boolean;

  @ApiPropertyOptional({ enum: ["day", "half_day", "hour"] })
  @IsOptional()
  @IsIn(["day", "half_day", "hour"])
  minUnit?: "day" | "half_day" | "hour";

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(0.5)
  @Max(365)
  maxDaysPerRequest?: number | null;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() requiresDocument?: boolean;

  @ApiPropertyOptional({ enum: ["all", "male", "female"] })
  @IsOptional()
  @IsIn(["all", "male", "female"])
  gender?: "all" | "male" | "female";

  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowDuringProbation?: boolean;

  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) sortOrder?: number;

  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsInt() @Min(0) @Max(365) minDaysBefore?: number | null;
  @MaxDays() maxDaysWeek?: number | null;
  @MaxDays() maxDaysMonth?: number | null;
  @MaxDays() maxDaysQuarter?: number | null;
  @MaxDays() maxDaysYear?: number | null;

  @IdList() departmentIds?: string[];
  @IdList() positionIds?: string[];
  @IdList() accountIds?: string[];

  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireAnnualUsed?: boolean;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(366) annualUsedThreshold?: number | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20000) description?: string;
}

export class UpdateLeaveTypeDto extends PartialType(CreateLeaveTypeDto) {
  @ApiPropertyOptional({ enum: ["active", "archived"] })
  @IsOptional()
  @IsIn(["active", "archived"])
  status?: "active" | "archived";
}

export class LeaveTypeHistoryDto {
  @ApiPropertyOptional() @IsOptional() @IsString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() to?: string;
  @ApiPropertyOptional({ enum: REASON_HISTORY_ACTIONS }) @IsOptional() @IsIn(REASON_HISTORY_ACTIONS) action?: ReasonHistoryQuery["action"];
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
}

export class LeaveRangeDto {
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE) fromDate!: string;
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE) toDate!: string;
  @ApiPropertyOptional({ example: "08:00" }) @IsOptional() @Matches(TIME) fromTime?: string;
  @ApiPropertyOptional({ example: "12:00" }) @IsOptional() @Matches(TIME) toTime?: string;
  @ApiPropertyOptional({ enum: ["first", "second"] }) @IsOptional() @IsIn(["first", "second"]) fromHalf?: "first" | "second";
  @ApiPropertyOptional({ enum: ["first", "second"] }) @IsOptional() @IsIn(["first", "second"]) toHalf?: "first" | "second";
}

// The payload of a leave request (POST /requests with type "leave").
export class LeavePayloadDto {
  @ApiProperty({ example: "annual" })
  @IsString()
  leaveTypeCode!: string;

  @ApiProperty({ type: [LeaveRangeDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => LeaveRangeDto)
  ranges!: LeaveRangeDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  reason?: string;

  @ApiPropertyOptional({ enum: ["markdown"] })
  @IsOptional()
  @IsIn(["markdown"])
  descriptionFormat?: "markdown";
}

export class BalanceQueryDto extends ListQueryDto {
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() departmentId?: string;
}

export class AdjustBalanceDto {
  @ApiProperty() @IsString() employeeId!: string;
  @ApiProperty() @IsString() leaveTypeId!: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year!: number;
  @ApiProperty({ example: 1.5, description: "Days to add (negative to remove)." }) @Type(() => Number) @IsNumber() amount!: number;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(1000) reason!: string;
}

export class PreviewLeaveDto extends LeavePayloadDto {
  @ApiPropertyOptional({ description: "The request being edited, left out of the overlap check." })
  @IsOptional()
  @IsString()
  requestId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() employeeId?: string;
}
