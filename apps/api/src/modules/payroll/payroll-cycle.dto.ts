import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";

export const payrollExportKeys = ["createdBy", "progress", "name", "status", "departments", "positions", "employees", "amount", "createdAt", "keyword", "period", "template"] as const;

export class CreatePayrollCycleDto {
  @IsUUID() templateId!: string;

  @IsInt() @Min(1) @Max(2147483647) templateVersion!: number;

  @IsString()
  @Matches(/^(?:20\d{2}|2100)-(?:0[1-9]|1[0-2])$/, { message: "Chọn tháng hợp lệ, từ năm 2000 đến 2100." })
  month!: string;

  @IsOptional() @IsIn(["manual", "attendance"]) source?: "manual" | "attendance";
  @IsOptional() @IsUUID() attendanceTemplateId?: string|null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  departmentIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  positionIds?: string[];
}

export class ExportPayrollSummaryDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(1000)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  cycleIds!: string[];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(payrollExportKeys.length)
  @ArrayUnique()
  @IsIn(payrollExportKeys, { each: true })
  fields?: typeof payrollExportKeys[number][];
}
