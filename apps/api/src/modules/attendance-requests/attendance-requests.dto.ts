import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayUnique, ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

// Payloads of the attendance-related request types (Phase 3b task 9, docs/design/approval-engine.md §6).
// They arrive inside POST /requests { type, payload } and are checked by each type's handler.

export class AbsenceRangeDto {
  @IsOptional() @IsString() @MaxLength(100) reasonId?: string;
  @IsOptional() @IsIn(["company","personal"]) kind?: "company"|"personal";
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE) date!: string;
  @ApiProperty({ example: "14:00" }) @Matches(TIME) fromTime!: string;
  @ApiProperty({ example: "16:00" }) @Matches(TIME) toTime!: string;
}

// LV-17: time out during working hours.
export class AbsencePayloadDto {
  @IsOptional() @IsBoolean() attendanceCloseRequested?: boolean;
  @ApiProperty({ enum: ["company", "personal"], description: "company = on company business (counts as worked); personal = taken off the hours worked." })
  @IsIn(["company", "personal"])
  kind!: "company" | "personal";

  @ApiProperty({ type: [AbsenceRangeDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => AbsenceRangeDto)
  ranges!: AbsenceRangeDto[];

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) reason?: string;
}

// LV-18: overtime. An end time not after the start time ends the next day.
class OvertimeRangeDto {
  @IsOptional() @IsIn(["work", "leave"]) compensationMode?: "work" | "leave";
  @IsOptional() @IsBoolean() attendanceCloseRequested?: boolean;
  @IsOptional() @IsArray() @ArrayUnique() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(100, { each: true }) gpsLocationIds?: string[];
  @IsOptional() @IsArray() @ArrayUnique() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(100, { each: true }) wifiLocationIds?: string[];
  @IsOptional() @IsString() @MaxLength(100) reasonId?: string;
  @IsOptional() @IsString() @MaxLength(1000) rowReason?: string;
  @IsOptional() @IsString() @MaxLength(300) attendanceLocation?: string;
  @IsOptional() @IsString() @MaxLength(300) attendancePosition?: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @ApiProperty({ example: "2026-12-01" }) @IsDateString({ strict: true }) @Matches(DATE) date!: string;
  @ApiProperty({ example: "18:00" }) @Matches(TIME) fromTime!: string;
  @ApiProperty({ example: "21:00" }) @Matches(TIME) toTime!: string;
}

export class OvertimePayloadDto extends OvertimeRangeDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) reason?: string;
}

export class OvertimeRangesDto {
  @ApiProperty({ type: [OvertimeRangeDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => OvertimeRangeDto)
  ranges!: OvertimeRangeDto[];

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) reason?: string;
  @IsOptional() @IsIn(["work", "leave"]) compensationMode?: "work" | "leave";
  @IsOptional() @IsBoolean() attendanceCloseRequested?: boolean;
}

// LV-20: explanation of a missing / wrong check-in or check-out. At least one time is required.
export class CheckinOutPayloadDto {
  @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiProperty({ example: "2026-12-01" }) @IsDateString({ strict: true }) @Matches(DATE) date!: string;
  @ApiPropertyOptional({ description: "Ngày bắt đầu ca khi chọn chốt Ra sau nửa đêm." })
  @IsOptional() @IsDateString({ strict: true }) @Matches(DATE) shiftDate?: string;
  @ApiPropertyOptional({ example: "08:00" }) @IsOptional() @Matches(TIME) checkIn?: string;
  @ApiPropertyOptional({ example: "17:00" }) @IsOptional() @Matches(TIME) checkOut?: string;
  @ApiPropertyOptional({ description: "Reason from the list \"Lý do checkin/out\" (LV-40)." }) @IsOptional() @IsString() @MaxLength(100) reasonId?: string;
  @ApiPropertyOptional({ description: "Name of the reason, when reasonId is not sent." }) @IsOptional() @IsString() @MaxLength(5000) reason?: string;
}

// LV-19: work another shift on a date.
export class ShiftChangePayloadDto {
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE) date!: string;
  @ApiPropertyOptional({ description: "Source shift displayed when the requester chose a replacement." }) @IsOptional() @IsString() @MaxLength(100) fromShiftId?: string;
  @ApiPropertyOptional({ description: "The shift to work instead for a change on the same day." }) @IsOptional() @IsString() toShiftId?: string;
  @ApiPropertyOptional({ description: "Replacement shifts or one day option (off, cancel, auto).", type: [String] })
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ArrayUnique() @IsString({ each: true }) @MaxLength(100, { each: true })
  toShiftIds?: string[];
  @IsOptional() @IsDateString({ strict: true }) @Matches(DATE) exchangeDate?: string;
  @IsOptional() @IsString() @MaxLength(100) colleagueId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) reason?: string;
}

// LV-21: resignation.
export class ResignationPayloadDto {
  @ApiProperty({ example: "2027-01-15", description: "Last working day." }) @Matches(DATE) lastWorkingDate!: string;
  @ApiProperty() @IsString() @MaxLength(5000) reason!: string;
  @ApiPropertyOptional({ description: "HR-39: Lý do thôi việc picked from the catalog." }) @IsOptional() @IsString() @MaxLength(200) reasonId?: string;
  @ApiPropertyOptional({ description: "What is handed over, and to whom." }) @IsOptional() @IsString() @MaxLength(5000) handover?: string;
}

export class RequestOptionsQueryDto {
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE) date!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() employeeId?: string;
}

export class TripRangeDto {
  @ApiProperty({ example: "2026-12-07" }) @Matches(DATE) fromDate!: string;
  @ApiProperty({ example: "2026-12-09" }) @Matches(DATE) toDate!: string;
  @ApiPropertyOptional({ example: "13:00", description: "Departure on the first day. Required when submitting." }) @IsOptional() @Matches(TIME) fromTime?: string;
  @ApiPropertyOptional({ example: "12:00", description: "Return on the last day. Required when submitting." }) @IsOptional() @Matches(TIME) toTime?: string;
}

class BusinessTripChargeDto {
  @IsString() @MaxLength(200) name!: string;
  @IsInt() @Min(0) @Max(10_000_000_000) amount!: number;
}

// LV-22 / LV-35: business trip.
export class BusinessTripPayloadDto {
  @IsOptional() @IsString() @MaxLength(300) address?: string;
  @IsOptional() @IsString() @MaxLength(1000) tripReason?: string;
  @IsOptional() @IsString() @MaxLength(100) tripReasonId?: string;
  @IsOptional() @IsString() @MaxLength(300) attendanceLocation?: string;
  @IsOptional() @IsBoolean() attendanceCloseRequested?: boolean;
  @ApiProperty({ type: [TripRangeDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => TripRangeDto)
  ranges!: TripRangeDto[];

  @ApiPropertyOptional({ enum: ["domestic", "international"] }) @IsOptional() @IsIn(["domestic", "international"])
  travelType?: "domestic" | "international";
  @ApiProperty({ example: "Đà Nẵng" }) @IsString() @MaxLength(300) destination!: string;
  @ApiPropertyOptional({ example: "Gặp đối tác, khảo sát cửa hàng" }) @IsOptional() @IsString() @MaxLength(5000) purpose?: string;
  @ApiPropertyOptional({ example: "Máy bay" }) @IsOptional() @IsString() @MaxLength(200) transport?: string;
  @ApiPropertyOptional({ example: 5000000, description: "Estimated cost in VND." }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000_000) estimatedCost?: number;

  @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => BusinessTripChargeDto)
  charges?: BusinessTripChargeDto[];
}

export class ShiftChangeEntriesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => ShiftChangePayloadDto)
  entries!: ShiftChangePayloadDto[];
  @IsOptional() @IsString() @MaxLength(5000) reason?: string;
}
