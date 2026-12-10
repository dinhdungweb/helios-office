import { ApiPropertyOptional, ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

// AT-39: filters of an attendance report (1Office "Bộ lọc" + "Xem theo").
export class AttendanceReportQueryDto {
  @ApiPropertyOptional({ example: "2026-12-01" }) @IsOptional() @Matches(DATE) from?: string;
  @ApiPropertyOptional({ example: "2026-12-10" }) @IsOptional() @Matches(DATE) to?: string;
  @ApiPropertyOptional({ example: "2026-12", description: "Month of the monthly overtime report." }) @IsOptional() @Matches(MONTH) month?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional({ description: "Attendance template whose people the report shows (Xem theo)." }) @IsOptional() @IsUUID() templateId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) q?: string;
  @ApiPropertyOptional({ minimum: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional({ minimum: 1, maximum: 200 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

export class AttendanceReportViewersDto {
  @ApiProperty({ type: [String], description: "Employees allowed to open the report; empty opens it to everyone with attendance read rights." })
  @IsArray() @ArrayMaxSize(200) @IsUUID("all", { each: true })
  employeeIds!: string[];
}
