import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, Matches } from "class-validator";

export class LeaveCalendarQueryDto {
  @ApiPropertyOptional({ example: "2026-12" }) @IsOptional() @Matches(/^\d{4}-\d{2}$/) month?: string;
  @ApiPropertyOptional({ description: "Defaults to my department." }) @IsOptional() @IsString() departmentId?: string;
}
