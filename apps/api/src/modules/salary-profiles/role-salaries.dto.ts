import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, Matches, MaxLength, ValidateNested } from "class-validator";
import { SalaryLineDto } from "./salary-profiles.dto";

// AT-54: "Lương lưu động" (and later AT-49 "Lương kiêm nhiệm") of an employee, saved as a whole like
// 1Office's "Cập nhật lương và phụ cấp lưu động" dialog.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const ROLE_SALARY_KINDS = ["mobile", "concurrent"] as const;
export type RoleSalaryKind = (typeof ROLE_SALARY_KINDS)[number];

export class RoleSalaryItemDto {
  @ApiProperty() @IsString() departmentId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() positionId?: string | null;
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE, { message: "Từ ngày không hợp lệ." }) effectiveFrom!: string;
  @ApiPropertyOptional({ example: "2026-12-31" }) @IsOptional() @Matches(DATE, { message: "Đến ngày không hợp lệ." }) effectiveTo?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string | null;
  @ApiProperty({ type: [SalaryLineDto] })
  @IsArray()
  @ArrayMinSize(1, { message: "Mỗi giai đoạn cần ít nhất một khoản lương hoặc phụ cấp." })
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SalaryLineDto)
  lines!: SalaryLineDto[];
}

export class SaveRoleSalariesDto {
  @ApiProperty({ type: [RoleSalaryItemDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => RoleSalaryItemDto)
  items!: RoleSalaryItemDto[];
}
