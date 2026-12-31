import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { DEPARTMENT_IMPORT_FIELDS, type AutoCreateField } from "./department-import";

const FIELDS = DEPARTMENT_IMPORT_FIELDS.length;

class DepartmentImportRowDto {
  @IsArray() @ArrayMaxSize(FIELDS) @IsString({ each: true }) @MaxLength(2000, { each: true })
  cells!: string[];
}

export class DepartmentImportDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(FIELDS) @IsInt({ each: true }) @Min(0, { each: true }) @Max(FIELDS - 1, { each: true })
  fields!: number[];

  @IsArray() @ArrayMaxSize(FIELDS) @IsString({ each: true }) @Matches(/^[A-Z]{1,3}$/, { each: true })
  columns!: string[];

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => DepartmentImportRowDto)
  rows!: DepartmentImportRowDto[];

  @IsOptional() @IsArray() @ArrayMaxSize(2) @IsIn(["businessUnit", "departmentType"], { each: true })
  autoCreate?: AutoCreateField[];
}
