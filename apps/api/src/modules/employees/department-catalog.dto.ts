import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from "class-validator";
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

export class DeleteDepartmentCatalogsDto {
  @ApiProperty({ type: [String] })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsString({ each: true })
  ids!: string[];
}
