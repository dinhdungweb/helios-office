import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { CATALOG_HISTORY_ACTIONS, type CatalogHistoryQuery } from "../employee-records/personnel-catalog";
import type { AutoCreateField } from "./department-import";

const trimmed = Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value));

export class DepartmentCatalogDto {
  @ApiProperty({ enum: ["businessUnit", "departmentType"] })
  @IsIn(["businessUnit", "departmentType"])
  kind!: AutoCreateField;

  @ApiProperty({ example: "Khối kinh doanh" })
  @trimmed @IsString() @IsNotEmpty() @MaxLength(200)
  name!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional() @IsBoolean()
  active?: boolean;
}

export class UpdateDepartmentCatalogDto {
  @ApiPropertyOptional()
  @ValidateIf((_body, value) => value !== undefined) @trimmed @IsString() @IsNotEmpty() @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @ValidateIf((_body, value) => value !== undefined) @IsBoolean()
  active?: boolean;
}

export class DepartmentCatalogHistoryDto {
  @ApiPropertyOptional({ example: "2027-01-01" })
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ example: "2027-01-31" })
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;

  @ApiPropertyOptional({ enum: CATALOG_HISTORY_ACTIONS })
  @IsOptional() @IsIn(CATALOG_HISTORY_ACTIONS)
  action?: CatalogHistoryQuery["action"];

  @ApiPropertyOptional({ default: 1 })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10_000)
  page?: number;
}

export class DeleteDepartmentCatalogsDto {
  @ApiProperty({ type: [String] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsString({ each: true })
  ids!: string[];
}
