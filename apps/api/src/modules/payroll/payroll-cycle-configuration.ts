import { Type } from "class-transformer";
import type { PayrollViewerRuleDto } from "./payroll-template-configuration";
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsISO8601, IsObject, IsString, Matches, MaxLength, ValidateIf, ValidateNested
} from "class-validator";

class ColumnDisplayDto {
  @IsString() @Matches(/^[\w-]{1,64}$/)
  key!: string;

  @IsString() @Matches(/\S/) @MaxLength(120)
  label!: string;

  @IsBoolean()
  showOnPayslip!: boolean;
}

export class PayrollCycleConfigurationDto {
  @IsISO8601({ strict: true })
  expectedRevision!: string;

  @IsString() @Matches(/\S/) @MaxLength(180)
  name!: string;

  @IsString() @Matches(/^[A-Z_][A-Z0-9_]{0,63}$/)
  keyword!: string;

  @ValidateIf((_, value) => value !== null)
  @IsString() @Matches(/^\d{4}-\d\d-\d\d$/) @IsISO8601({ strict: true })
  payDate!: string | null;

  @IsString() @MaxLength(2000)
  description!: string;

  @IsBoolean()
  showPayslip!: boolean;

  @IsArray() @ArrayMaxSize(20) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true })
  managerIds!: string[];

  @IsArray() @ArrayMaxSize(50) @ArrayUnique() @IsString({ each: true }) @MaxLength(80, { each: true })
  followerIds!: string[];

  @IsArray() @ArrayMaxSize(160) @ArrayUnique((column: ColumnDisplayDto | null) => column?.key)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => ColumnDisplayDto)
  columns!: ColumnDisplayDto[];
}

export type CycleConfiguration = Pick<PayrollCycleConfigurationDto, "payDate" | "description" | "managerIds" | "followerIds" | "columns"> & {
  linkSummary?: boolean; payrollMethod?: "day_work" | "piecework";
  viewerRules?: PayrollViewerRuleDto[];
};

export function columnDisplay<T extends { key: string; label: string; showOnPayslip?: boolean }>(
  columns: T[], configuration: Pick<CycleConfiguration, "columns"> | null
): T[] {
  if (!configuration?.columns.length) return columns;
  const overrides = new Map(configuration.columns.map((column) => [column.key, column]));
  return columns.map((column) => {
    const override = overrides.get(column.key);
    if (!override) return column;
    return { ...column, label: override.label,
      ...(column.showOnPayslip !== undefined && { showOnPayslip: override.showOnPayslip }) };
  });
}
