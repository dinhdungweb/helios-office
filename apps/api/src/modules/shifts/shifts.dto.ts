import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import {
  LateCountMode,
  MissingPunchMode,
  OutsideShiftMode,
  OvernightAttribution,
  PunchPairingMode,
  ShiftType,
  WorkUnitMode
} from "@prisma/client";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested
} from "class-validator";
import { MID_SHIFT_OVERTIME_MODES, OVERTIME_SEGMENT_MODES, type MidShiftOvertimeMode, type OvertimeSegmentMode } from "./shift-rules";
import { HOLIDAY_CREATE_SCOPES, type HolidayCreateScope } from "./holiday-create-access";

export const TIMESHEET_SPLITS = ["none", "standard", "department_position", "position_salary", "salary", "contract", "job_standard", "level", "work_form", "shift_type"] as const;
export const TIMESHEET_DISPLAYS = ["total_units", "total_hours", "total_minutes", "shift_units", "shift_hours", "shift_minutes"] as const;

// Times are minutes after midnight (0–1439) in the company time zone; the web converts HH:MM.

// AT-30: one work segment of a multi-segment shift ("Nhiều khoảng làm việc").
export class ShiftSegmentDto {
  @ApiProperty({ example: 480 }) @IsInt() @Min(0) @Max(1439) startMinute!: number;
  @ApiProperty({ example: 720 }) @IsInt() @Min(0) @Max(1439) endMinute!: number;
  @ApiProperty({ example: 0.5 }) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(3) workUnits!: number;
}

// AT-30: one fixed overtime window ("Ca làm thêm").
export class ShiftOvertimeSegmentDto {
  @ApiProperty({ example: 1080 }) @IsInt() @Min(0) @Max(1439) startMinute!: number;
  @ApiProperty({ example: 1260 }) @IsInt() @Min(0) @Max(1439) endMinute!: number;
  @ApiProperty({ description: "Từ giờ là ngày hôm sau ngày bắt đầu ca chính" }) @IsBoolean() nextDay!: boolean;
  @ApiProperty({ enum: OVERTIME_SEGMENT_MODES }) @IsIn(OVERTIME_SEGMENT_MODES) mode!: OvertimeSegmentMode;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_, value) => value !== null) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 5 }) @Min(0) @Max(3) workUnits?: number | null;
}

export class ShiftImportLineDto {
  @IsArray() @ArrayMaxSize(37) @IsString({each:true}) @MaxLength(1024,{each:true}) cells!: string[];
}

export class ShiftImportDto {
  @IsOptional() @IsArray() @ArrayMaxSize(37) @ArrayUnique()
  @IsString({each:true}) @Matches(/^(?:[A-Z]|[A-C][A-Z])$/,{each:true}) columns?: string[];

  @IsArray() @ArrayMinSize(3) @ArrayMaxSize(37) @ArrayUnique()
  @IsInt({each:true}) @Min(0,{each:true}) @Max(36,{each:true}) fields!: number[];

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({each:true}) @Type(()=>ShiftImportLineDto) rows!: ShiftImportLineDto[];
}

export class CreateShiftDto {
  @ApiPropertyOptional({ description: "Active when first created" })
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiProperty({ example: "HC" })
  @IsString()
  @Matches(/^[A-Za-z0-9À-ỹ_-]{1,100}$/, { message: "Mã ca gồm 1–100 ký tự chữ, số, gạch ngang hoặc gạch dưới." })
  code!: string;

  @ApiProperty({ example: "Hành chính" })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ enum: ShiftType, default: ShiftType.fixed })
  @IsOptional()
  @IsEnum(ShiftType)
  type?: ShiftType;

  @ApiPropertyOptional({ example: "#2563eb" })
  @IsOptional()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string | null;

  @ApiProperty({ example: 480 })
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute!: number;

  @ApiProperty({ example: 1020 })
  @IsInt()
  @Min(0)
  @Max(1439)
  endMinute!: number;

  @ApiPropertyOptional({ example: 720, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(1439)
  breakStartMinute?: number | null;

  @ApiPropertyOptional({ example: 780, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(1439)
  breakEndMinute?: number | null;

  @ApiPropertyOptional({ description: "Flexible shifts only: minutes to work inside the window", nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(1440)
  requiredMinutes?: number | null;

  @ApiPropertyOptional({ example: 1, description: "Work units for a full shift" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 5 })
  @Min(0.25)
  @Max(3)
  workUnits?: number;

  // Overrides of the company policy; null = use the policy.
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(120)
  lateGraceMinutes?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(120)
  earlyGraceMinutes?: number | null;

  @ApiPropertyOptional({ enum: LateCountMode, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsEnum(LateCountMode)
  lateCountMode?: LateCountMode | null;

  @ApiPropertyOptional({ enum: MissingPunchMode, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsEnum(MissingPunchMode)
  missingPunchMode?: MissingPunchMode | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(720)
  punchWindowBeforeMinutes?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(720)
  punchWindowAfterMinutes?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @ApiPropertyOptional({ description: "Automatically calculate scheduled attendance after shift end" })
  @IsOptional()
  @IsBoolean()
  autoAttendance?: boolean;

  @ApiPropertyOptional({ type: [String], description: "Auto checkout positions. Empty disables automatic checkout." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  autoCheckoutPositionIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  autoCheckoutLevelIds?: string[];

  // AT-29: detect this shift from the punches on days without an assignment.
  @ApiPropertyOptional({ description: "Detect this shift from the punches on days without an assignment" })
  @IsOptional()
  @IsBoolean()
  autoDetect?: boolean;

  @ApiPropertyOptional({ type: [String], description: "Departments the detection applies to; empty = all" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  applyDepartmentIds?: string[];

  @ApiPropertyOptional({ type: [String], description: "Positions the detection applies to; empty = all" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  applyPositionIds?: string[];

  @ApiPropertyOptional({ type: [String], description: "Job titles for shift detection; empty = all" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  applyJobTitleIds?: string[];

  // Like 1Office's "Vị trí định vị GPS" / "Địa chỉ chấm Wifi" on a shift: the places its check-ins
  // are accepted at when the policy checks applicable entities.
  @ApiPropertyOptional({ type: [String], description: "Check-in places (AttendanceLocation ids) of this shift" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  locationIds?: string[];

  // AT-30: two or more segments make a multi-segment shift (fixed): its start / end / units follow them.
  @ApiPropertyOptional({ type: [ShiftSegmentDto], nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => ShiftSegmentDto)
  segments?: ShiftSegmentDto[] | null;

  // AT-30 "Cài đặt giữa ca".
  @ApiPropertyOptional() @IsOptional() @IsArray() @ArrayMaxSize(500) @ArrayUnique()
  @IsString({each:true}) @MaxLength(120,{each:true})
  automationTargets?: string[];
  @ApiPropertyOptional() @IsOptional() @IsIn(["none","shift","with_break"]) flexMode?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1439) flexBeforeMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(1439) flexAfterMinutes?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() flexAfterLeave?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() autoOnHoliday?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() timeChangeLeave?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() midShiftPunchRequired?: boolean;
  @ApiPropertyOptional({ enum: MID_SHIFT_OVERTIME_MODES }) @IsOptional() @IsIn(MID_SHIFT_OVERTIME_MODES) midShiftOvertimeMode?: MidShiftOvertimeMode;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() midShiftLateEarly?: boolean;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_, value) => value !== null) @IsInt() @Min(0) @Max(720) midShiftCheckoutWindowMinutes?: number | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_, value) => value !== null) @IsInt() @Min(0) @Max(720) midShiftCheckinWindowMinutes?: number | null;

  // AT-30 "Ca làm thêm" and "Tính giờ ca làm thêm theo ngày của ca chính".
  @ApiPropertyOptional({ type: [ShiftOvertimeSegmentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @ValidateNested({ each: true })
  @Type(() => ShiftOvertimeSegmentDto)
  overtimeSegments?: ShiftOvertimeSegmentDto[];

  @ApiPropertyOptional() @IsOptional() @IsBoolean() overtimeOnShiftDate?: boolean | null;
}

export class UpdateShiftDto extends PartialType(CreateShiftDto) {}

// AT-06. Fields left out keep their stored value.
export class UpdateAttendancePolicyDto {
  @ApiPropertyOptional({ example: "Asia/Ho_Chi_Minh" })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @ApiPropertyOptional({ example: [1, 2, 3, 4, 5], description: "ISO weekdays, 1 = Monday … 7 = Sunday" })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  workWeekdays?: number[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  defaultShiftId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(120)
  lateGraceMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(120)
  earlyGraceMinutes?: number;

  @ApiPropertyOptional({ enum: LateCountMode })
  @IsOptional()
  @IsEnum(LateCountMode)
  lateCountMode?: LateCountMode;

  @ApiPropertyOptional({ enum: [0, 5, 15, 30] })
  @IsOptional()
  @IsIn([0, 5, 15, 30])
  roundingMinutes?: number;

  @ApiPropertyOptional({ enum: PunchPairingMode })
  @IsOptional()
  @IsEnum(PunchPairingMode)
  punchPairing?: PunchPairingMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(720)
  punchWindowBeforeMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(720)
  punchWindowAfterMinutes?: number;

  @ApiPropertyOptional({ enum: OvernightAttribution })
  @IsOptional()
  @IsEnum(OvernightAttribution)
  overnightAttribution?: OvernightAttribution;

  @ApiPropertyOptional({ enum: MissingPunchMode })
  @IsOptional()
  @IsEnum(MissingPunchMode)
  missingPunchMode?: MissingPunchMode;

  @ApiPropertyOptional({ enum: WorkUnitMode })
  @IsOptional()
  @IsEnum(WorkUnitMode)
  workUnitMode?: WorkUnitMode;

  @ApiPropertyOptional({ enum: [1, 25, 50], description: "Rounding step in hundredths of a unit" })
  @IsOptional()
  @IsIn([1, 25, 50])
  workUnitRoundingHundredths?: number;

  @ApiPropertyOptional({ enum: OutsideShiftMode })
  @IsOptional()
  @IsEnum(OutsideShiftMode)
  outsideShiftMode?: OutsideShiftMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(1000)
  overtimeWeekdayPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(1000)
  overtimeRestDayPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(100)
  @Max(1000)
  overtimeHolidayPercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  nightAllowancePercent?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  holidayPaid?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireTimesheetConfirmation?: boolean;

  @ApiPropertyOptional({ description: "AT-23: remind people with a missing punch the day before" })
  @IsOptional()
  @IsBoolean()
  missingPunchReminder?: boolean;

  @ApiPropertyOptional({ example: "08:30", description: "Local time the reminder is sent" })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: "Giờ nhắc phải có dạng HH:mm." })
  missingPunchReminderTime?: string;

  // AT-28: 1Office's general attendance settings.
  @ApiPropertyOptional({ enum: ["minute", "second"], description: "Count lateness ignoring seconds (minute) or to the second" })
  @IsOptional()
  @IsIn(["minute", "second"])
  lateEarlyUnit?: "minute" | "second";

  @ApiPropertyOptional({ enum: ["none", "split", "split_full"], description: "Share a night shift's hours with the next calendar day" })
  @IsOptional()
  @IsIn(["none", "split", "split_full"])
  overnightSplit?: "none" | "split" | "split_full";

  @ApiPropertyOptional({ example: 2, description: "As 1Office: default 2, at most 30; 1 means every day needs its own check-in/out" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  continuousShiftMaxDays?: number;

  @ApiPropertyOptional({ example: 3, description: "null = no limit; days after creation an assignment may still be changed" })
  @IsOptional()
  @ValidateIf((_dto, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(365)
  shiftEditWindowDays?: number | null;

  @ApiPropertyOptional({ example: 30, description: "null = no limit; latest scheduled date = earliest date of the assignment + N (as 1Office)" })
  @IsOptional()
  @ValidateIf((_dto, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(366)
  shiftCreateAheadDays?: number | null;

  // AT-41: 1Office "Hiển thị trên bảng chấm công", "Chốt đơn từ" and "Hệ số làm tròn phép".
  @ApiPropertyOptional({ enum: TIMESHEET_DISPLAYS, description: "What a day cell of the timesheet shows by default" })
  @IsOptional()
  @IsIn(TIMESHEET_DISPLAYS)
  timesheetDisplay?: (typeof TIMESHEET_DISPLAYS)[number];

  @ApiPropertyOptional({ enum: ["manual", "auto"], description: "Chốt đơn by hand on the timesheet, or automatically N days after the month ends" })
  @IsOptional()
  @IsIn(["manual", "auto"])
  requestsLockMode?: "manual" | "auto";

  @ApiPropertyOptional({ example: 10, description: "Days after the month ends before requests are locked automatically" })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(31)
  requestsLockAfterDays?: number;

  @ApiPropertyOptional({ example: 2, description: "Decimals kept on hour-based leave units: 0, 1 or 2" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2)
  leaveRoundingDecimals?: number;

  @ApiPropertyOptional({ description: "Department heads may edit attendance of their departments" })
  @IsOptional()
  @IsBoolean()
  departmentHeadCanEditAttendance?: boolean;

  @ApiPropertyOptional({ enum: TIMESHEET_SPLITS, isArray: true, description: "Split a person's timesheet row when these change during the month" })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(TIMESHEET_SPLITS.length)
  @IsIn(TIMESHEET_SPLITS, { each: true })
  timesheetSplit?: Array<(typeof TIMESHEET_SPLITS)[number]>;

  // AT-44: 1Office "Mã chấm công lấy theo".
  @ApiPropertyOptional({ enum: ["employee_code", "manual"], description: "Match machine codes by employee code first, or by the typed attendance code" })
  @IsOptional()
  @IsIn(["employee_code", "manual"])
  attendanceCodeSource?: "employee_code" | "manual";

  // AT-45: 1Office "Khoảng thời gian rỗi được phép miễn chốt", in minutes (0 = off).
  @ApiPropertyOptional({ example: 15, description: "Two shifts at most this many minutes apart need no punches in between" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(720)
  shiftGapExemptMinutes?: number;

  // AT-46: 1Office "Thời gian tối đa cho phép nhân sự xem bảng chấm công cá nhân đã chốt" (0 = Tất cả).
  @ApiPropertyOptional({ example: 2, description: "0 = every month; N = only locked months among the N before the current one" })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(12)
  personalTimesheetMonths?: number;

  // AT-47: 1Office "Ứng trước ngày công".
  @ApiPropertyOptional({ description: "Show employees the month's provisional units through month end" })
  @IsOptional()
  @IsBoolean()
  advanceWorkdays?: boolean;

  // AT-48: 1Office "Quyền được tạo mới Quản lý ngày nghỉ" (empty = anyone with the create permission).
  @ApiPropertyOptional({ enum: HOLIDAY_CREATE_SCOPES, isArray: true, description: "Attendance management scopes allowed to create days off" })
  @IsOptional()
  @IsArray()
  @IsIn(HOLIDAY_CREATE_SCOPES, { each: true })
  holidayCreateScopes?: HolidayCreateScope[];

  // AT-50: 1Office "Định dạng thời gian" hiển thị trên bảng chấm công.
  @ApiPropertyOptional({ enum: ["24h", "12h"], description: "Clock format of times on timesheets" })
  @IsOptional()
  @IsIn(["24h", "12h"])
  timeFormat?: "24h" | "12h";

  // AT-51: 1Office "Tính thời gian ra ngoài trong ca theo chốt vào/ra" (OUTSIDE_MINUTE).
  @ApiPropertyOptional({ description: "Count minutes between an out punch and the next in punch inside a shift" })
  @IsOptional()
  @IsBoolean()
  outsidePunchGaps?: boolean;

  // AT-52: 1Office "Cho phép giờ làm thêm qua ngày tính vào ngày hôm trước".
  @ApiPropertyOptional({ description: "Count an overnight overtime window wholly on its start date" })
  @IsOptional()
  @IsBoolean()
  overtimeOvernightToStartDay?: boolean;

  @ApiPropertyOptional({ description: "Count the start / end of overtime not asking for attendance close as punches of the main shift" })
  @IsOptional()
  @IsBoolean()
  overtimeRequestPunches?: boolean;

  @ApiPropertyOptional({ description: "Payroll mobile salary equals the main salary; off = the profile's mobile salary, 0 when none" })
  @IsOptional()
  @IsBoolean()
  mobileSalaryFromMain?: boolean;

  @ApiPropertyOptional({ description: "Leave (not by the hour) on a date drops that date's business trip" })
  @IsOptional()
  @IsBoolean()
  leaveOverridesBusinessTrip?: boolean;

  @ApiPropertyOptional({ description: "Unpaid leave covering the whole shift on a holiday replaces the holiday credit" })
  @IsOptional()
  @IsBoolean()
  unpaidLeaveCancelsHoliday?: boolean;

  @ApiPropertyOptional({ description: "Payroll of a concurrent department uses the concurrent salary" })
  @IsOptional()
  @IsBoolean()
  concurrentSalaryByDepartment?: boolean;
}
