import { IsObject, IsOptional, IsString, Matches, MaxLength } from "class-validator";

const decimal = /^\d{1,20}(?:\.\d{1,10})?$/;

export class PayrollCyclePreviewDto {
  @IsString() @Matches(/\S/) @MaxLength(100) employeeId!: string;

  @IsOptional() @IsString() @Matches(decimal) standardWorkdays?: string;
  @IsOptional() @IsString() @Matches(decimal) basicSalary?: string;
  @IsOptional() @IsString() @Matches(decimal) insuranceSalary?: string;
  @IsOptional() @IsObject() importedValues?: Record<string, string>;
  @IsOptional() @IsObject() importsBySegment?: Record<string, Record<string, string>>;
}
