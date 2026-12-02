import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";

// PY-07 (Phase 4 task 4). Amounts are whole VND.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_AMOUNT = 999_999_999_999;
export const SALARY_COMPONENT_KINDS = ["salary", "allowance"] as const;

export class CreateSalaryComponentDto {
  @ApiProperty({ example: "Phụ cấp ăn trưa" }) @IsString() @MinLength(2) @MaxLength(200) name!: string;
  @ApiProperty({ enum: SALARY_COMPONENT_KINDS }) @IsIn(SALARY_COMPONENT_KINDS) kind!: (typeof SALARY_COMPONENT_KINDS)[number];
  @ApiPropertyOptional({ example: "lunch", description: "Generated from the name when left out." })
  @IsOptional()
  @Matches(/^[a-z][a-z0-9_]{1,49}$/, { message: "Mã chỉ gồm chữ thường không dấu, số và dấu gạch dưới." })
  code?: string;
  // The catalog edit dialog sends "true" / "false" from a select.
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => (value === "true" ? true : value === "false" ? false : value)) @IsBoolean() taxable?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => (value === "true" ? true : value === "false" ? false : value)) @IsBoolean() insurable?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
}

export class UpdateSalaryComponentDto extends PartialType(CreateSalaryComponentDto) {
  @ApiPropertyOptional({ enum: ["active", "archived"] }) @IsOptional() @IsIn(["active", "archived"]) status?: "active" | "archived";
}

export class SalaryLineDto {
  @ApiProperty() @IsString() componentId!: string;
  @ApiProperty({ example: 15000000 }) @Type(() => Number) @IsInt({ message: "Số tiền phải là số nguyên (đồng)." }) @Min(0) @Max(MAX_AMOUNT) amount!: number;
}

export class CreateSalaryProfileDto {
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE, { message: "Ngày hiệu lực không hợp lệ." }) effectiveFrom!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
  @ApiPropertyOptional({ example: 6000000, description: "Salary used for social insurance." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_AMOUNT)
  insuranceSalary?: number;
  @ApiProperty({ type: [SalaryLineDto] })
  @IsArray()
  @ArrayMinSize(1, { message: "Thêm ít nhất một khoản lương hoặc phụ cấp." })
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SalaryLineDto)
  lines!: SalaryLineDto[];
}
