import { PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsNumber,
  IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf, ValidateNested
} from "class-validator";

const amountLimit = 999_999_999_999;
export const missingGradeLevel = "Vui lòng thiết lập ít nhất một bậc lương.";
const id = /^[\w-]{1,128}$/;

export class GradePositionDto {
  @Matches(id) positionId!: string;
}

export class CreateGradePositionDto {
  @IsOptional() @IsString() @MaxLength(100) code?: string;
  @IsString() @Matches(/\S/u) @MaxLength(200) name!: string;
  @IsOptional() @Matches(id) parentId?: string;
  @IsOptional() @Matches(id) titleId?: string;
  @IsOptional() @Matches(id) permissionGroupId?: string;
  @ValidateIf((_, value) => value !== undefined)
  @IsInt() @Min(0) @Max(amountLimit) salaryMin?: number;
  @ValidateIf((_, value) => value !== undefined)
  @IsInt() @Min(0) @Max(amountLimit) salaryMax?: number;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}

export class GradeLevelDto {
  @IsInt() @Min(1) @Max(999) level!: number;
  @IsInt() @Min(0) @Max(1200) months!: number;
  @ValidateIf((_, value) => value !== undefined)
  @IsInt() @Min(0) @Max(amountLimit)
  amount?: number;
  @ValidateIf((_, value) => value !== undefined)
  @IsInt() @Min(0) @Max(amountLimit)
  min?: number;
  @ValidateIf((_, value) => value !== undefined)
  @IsInt() @Min(0) @Max(amountLimit)
  max?: number;
  @ValidateIf((_, value) => value !== undefined)
  @IsNumber() @Min(0.000001) @Max(999999.999999)
  coefficient?: number;
}

export class CreateSalaryGradeDto {
  @IsString() @Matches(/\S/u) @MaxLength(100) code!: string;
  @IsString() @Matches(/\S/u) @MaxLength(200) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string | null;
  @IsIn(["fixed", "range", "coefficient"]) kind!: "fixed" | "range" | "coefficient";
  @ValidateIf((_, value) => value !== undefined)
  @IsInt() @Min(1) @Max(amountLimit)
  baseAmount?: number;
  @IsIn(["active", "archived"]) status!: "active" | "archived";
  @IsBoolean() editable!: boolean;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @ArrayUnique() @Matches(id, { each: true })
  positionIds!: string[];
  @IsArray() @ArrayMinSize(1, { message: missingGradeLevel }) @ArrayMaxSize(999) @IsObject({ each: true })
  @ValidateNested({ each: true }) @Type(() => GradeLevelDto)
  levels!: GradeLevelDto[];
}

export class UpdateSalaryGradeDto extends PartialType(CreateSalaryGradeDto, { skipNullProperties: false }) {
  @IsISO8601({ strict: true }) @Matches(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
  updatedAt!: string;
}

export class DeleteSalaryGradeDto {
  @IsISO8601({ strict: true }) @Matches(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
  updatedAt!: string;
}

export class SalaryGradeVersionDto extends DeleteSalaryGradeDto {
  @Matches(id) id!: string;
}

export class DeleteSalaryGradesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @ArrayUnique((item: SalaryGradeVersionDto) => item?.id)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => SalaryGradeVersionDto)
  items!: SalaryGradeVersionDto[];
}

export class ExportSalaryGradesDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10000) @ArrayUnique() @Matches(id, { each: true })
  ids?: string[];
}

export class ImportSalaryGradesDto {
  @IsOptional() @Matches(/^[1-9]\d{0,6}$/) startRow?: string;
  @IsOptional() @Matches(/^[1-9]\d{0,6}$/) endRow?: string;
  @IsOptional() @IsString() @MaxLength(1024) mapping?: string;
}
