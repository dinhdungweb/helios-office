import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import type { Prisma } from "@prisma/client";

// Versioned defaults: changing a template never rewrites an existing cycle.
export class PayrollTemplateDefaultsDto {
  @IsString() @Matches(/^[A-Z_][A-Z0-9_]{0,63}$/) keyword!: string;
  @IsIn(["manual", "attendance"]) source!: "manual" | "attendance";
  @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true }) departmentIds!: string[];
  @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true }) positionIds!: string[];
  @IsArray() @ArrayMaxSize(20) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true }) managerIds!: string[];
  @IsArray() @ArrayMaxSize(50) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true }) followerIds!: string[];
  @IsBoolean() showPayslip!: boolean;
  @IsString() @MaxLength(2000) description!: string;
  @IsOptional() @IsIn(["day_work", "piecework"]) payrollMethod?: "day_work" | "piecework";
}

export function templateDefaults(value: Prisma.JsonValue | null | undefined): PayrollTemplateDefaultsDto | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as unknown as PayrollTemplateDefaultsDto : null;
}

export function templateOutputColumns(columns: { key: string; inputType?: string }[]) {
  // These are reserved, explicitly named output columns, not guesses based on titles/order.
  const numeric = new Set(columns.filter(column => column.inputType !== "text").map(column => column.key));
  return numeric.has("THUC_LINH") ? { netKey: "THUC_LINH", grossKey: numeric.has("TONG_THUNHAP") ? "TONG_THUNHAP" : null } : undefined;
}
