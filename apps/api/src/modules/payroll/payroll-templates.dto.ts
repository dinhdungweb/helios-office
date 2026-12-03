import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

class PayrollTemplateConfigurationDto {
  @IsString() @Matches(/\S/) @MaxLength(120) name!: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50)
  @ValidateNested({ each: true }) @Type(() => PayrollPreviewColumnDto)
  columns!: PayrollPreviewColumnDto[];
}

export class CreatePayrollTemplateDto extends PayrollTemplateConfigurationDto {
  @IsOptional() @IsString() @Matches(/^[A-Za-z][A-Za-z0-9_]{0,39}$/) code?: string;
}

export class UpdatePayrollTemplateDto extends PayrollTemplateConfigurationDto {
  @IsInt() @Min(1) @Max(2147483647) expectedVersion!: number;
}
