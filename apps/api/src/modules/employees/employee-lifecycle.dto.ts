import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsString, IsOptional, Matches, MaxLength, MinLength } from "class-validator";

export class ScheduleTerminationDto {
  @ApiProperty({ example: "2026-12-31" })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  lastWorkingDate!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  handover?: string;
}

export class CancelTerminationDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
}
