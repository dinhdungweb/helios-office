import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";
import { PayrollTemplateDefaultsDto } from "./payroll-template-configuration";

class PayrollTemplateConfigurationDto {
  @IsString() @Matches(/\S/) @MaxLength(120) name!: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50)
  @ValidateNested({ each: true }) @Type(() => PayrollPreviewColumnDto)
  columns!: PayrollPreviewColumnDto[];

  @IsOptional() @ValidateNested() @Type(() => PayrollTemplateDefaultsDto)
  configuration?: PayrollTemplateDefaultsDto;
}

export class CreatePayrollTemplateDto extends PayrollTemplateConfigurationDto {
  @IsOptional() @IsString() @Matches(/^[A-Za-z][A-Za-z0-9_]{0,39}$/) code?: string;
}

export class UpdatePayrollTemplateDto extends PayrollTemplateConfigurationDto {
  @IsInt() @Min(1) @Max(2147483647) expectedVersion!: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

export const payrollTemplateExportKeys = ["createdBy", "code", "name", "keyword", "status", "departments", "positions", "managers", "followers", "version", "updatedAt"] as const;

export class PayrollTemplateIdsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @ArrayUnique() @IsUUID(undefined, { each: true })
  templateIds!: string[];
}

export class PayrollTemplateStatusDto extends PayrollTemplateIdsDto {
  @IsBoolean() active!: boolean;
}

export class ExportPayrollTemplatesDto extends PayrollTemplateIdsDto {
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(payrollTemplateExportKeys.length) @ArrayUnique()
  @IsIn(payrollTemplateExportKeys, { each: true })
  fields?: typeof payrollTemplateExportKeys[number][];
}
