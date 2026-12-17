import { ApiPropertyOptional, ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
// Record ids are UUIDs or seeded slugs such as org-helios-hr / emp-001.
const ID = /^[A-Za-z0-9_-]{1,100}$/;

// AT-39: filters of an attendance report (1Office "Bộ lọc" + "Xem theo").
export class AttendanceReportQueryDto {
  @ApiPropertyOptional({ example: "2026-12-01" }) @IsOptional() @Matches(DATE) from?: string;
  @ApiPropertyOptional({ example: "2026-12-10" }) @IsOptional() @Matches(DATE) to?: string;
  @ApiPropertyOptional({ example: "2026-12", description: "Month of the monthly overtime report." }) @IsOptional() @Matches(MONTH) month?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^(month|quarter|year)$/) viewBy?: "month" | "quarter" | "year";
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Za-z0-9_-]{1,100}(,[A-Za-z0-9_-]{1,100}){0,99}$/) departmentIds?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(ID) departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(ID) positionId?: string;
  @ApiPropertyOptional({ description: "Attendance template whose people the report shows (Xem theo)." }) @IsOptional() @Matches(ID) templateId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) q?: string;
  @ApiPropertyOptional({ enum: ["yes","no"] }) @IsOptional() @Matches(/^(yes|no)$/) workStatus?: "yes" | "no";
  @ApiPropertyOptional({ minimum: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional({ minimum: 1, maximum: 200 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

export class AttendanceReportViewersDto {
  @ApiProperty({ type: [String], description: "Employees allowed to open the report; empty opens it to everyone with attendance read rights." })
  @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) @Matches(ID, { each: true })
  employeeIds!: string[];

  @ApiPropertyOptional({ type: [String], description: "Dynamic viewer group keys from the report catalog." })
  @IsOptional() @IsArray() @ArrayMaxSize(200) @IsString({ each: true })
  @Matches(/^@(?:(?:department|position|jobTitle|permission|supervisor):[A-Za-z0-9_-]{1,100}|(?:positionAt|departmentPosition):[A-Za-z0-9_-]{1,100}:[A-Za-z0-9_-]{1,100}|(?:position|jobTitle)Relative:[A-Za-z0-9_-]{1,100}:(?:department|branch|company|management))$/, { each: true })
  groupIds?: string[];
}
