import { PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsObject, IsOptional, IsString,
  Matches, Max, MaxLength, Min, ValidateIf, ValidateNested
} from "class-validator";

export type CatalogKind = "salary" | "allowance";
export type CatalogUnit = "day" | "month" | "year";
const id = /^[\w-]{1,128}$/;

export class CatalogRoute {
  @IsIn(["salary", "allowance"]) kind!: CatalogKind;
}

export class CatalogItemRoute extends CatalogRoute {
  @Matches(id) id!: string;
}

export class CatalogItemInput {
  @IsString() @Matches(/\S/u) @MaxLength(200) name!: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsString() @MaxLength(50) @Matches(/\S/u) code?: string;
  @IsOptional() @IsInt() @Min(0) @Max(999_999_999_999) amount?: number | null;
  @IsOptional() @IsBoolean() taxable?: boolean | null;
  @IsOptional() @IsIn(["day", "month", "year"]) unit?: CatalogUnit | null;
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(["active", "archived"]) status?: "active" | "archived";
}

export class CatalogCreate {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => CatalogItemInput)
  items!: CatalogItemInput[];
}

export class CatalogUpdate extends PartialType(CatalogItemInput, { skipNullProperties: false }) {
  @IsISO8601({ strict: true }) @Matches(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
  updatedAt!: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsArray() @ArrayMaxSize(499) @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => CatalogItemInput)
  append?: CatalogItemInput[];
}

export class CatalogDelete {
  @IsISO8601({ strict: true }) @Matches(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
  updatedAt!: string;
}

export class CatalogVersion extends CatalogDelete {
  @Matches(id) id!: string;
}

export class CatalogSelection {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @ArrayUnique((row: CatalogVersion) => row?.id)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => CatalogVersion)
  items!: CatalogVersion[];
}

export class CatalogExport {
  @ValidateIf((_, value) => value !== undefined)
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10_000) @ArrayUnique() @Matches(id, { each: true })
  ids?: string[];
}

export class CatalogImport {
  @IsOptional() @Matches(/^[1-9]\d{0,6}$/) startRow?: string;
  @IsOptional() @Matches(/^[1-9]\d{0,6}$/) endRow?: string;
  @IsOptional() @IsString() @MaxLength(1024) mapping?: string;
}
