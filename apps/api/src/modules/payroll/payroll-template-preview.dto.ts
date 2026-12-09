import { Type } from "class-transformer";
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateNested
} from "class-validator";

const sources = ["system", "formula", "constant", "import"] as const;
const aggregates = ["sum", "min", "max", "last", "average"] as const;

export class PayrollPreviewColumnDto {
  @IsString() @Matches(/^[A-Za-z][A-Za-z0-9_]{0,39}$/) key!: string;
  @IsString() @MinLength(1) @MaxLength(100) label!: string;
  @IsIn(sources) source!: (typeof sources)[number];
  @IsOptional() @IsString() @MaxLength(500) value?: string;
  @IsIn(aggregates) aggregate!: (typeof aggregates)[number];
  @IsOptional() @IsString() @MaxLength(500) aggregateFormula?: string;
  @IsOptional() @IsIn(["number", "text"]) inputType?: "number" | "text";
  @IsOptional() @IsBoolean() showOnPayslip?: boolean;
  @IsOptional() @IsBoolean() showInSummary?: boolean;
  @IsOptional() @IsIn(["sum", "min", "max", "average"]) summaryAggregate?: "sum" | "min" | "max" | "average";
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}

export class PayrollPreviewSegmentDto {
  @IsObject() systemValues!: Record<string, string>;
  @IsObject() importedValues!: Record<string, string>;
}

export class PayrollTemplatePreviewDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50)
  @ValidateNested({ each: true }) @Type(() => PayrollPreviewColumnDto)
  columns!: PayrollPreviewColumnDto[];

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(30)
  @ValidateNested({ each: true }) @Type(() => PayrollPreviewSegmentDto)
  segments!: PayrollPreviewSegmentDto[];
}
