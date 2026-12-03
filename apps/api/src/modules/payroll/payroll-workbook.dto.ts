import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from "class-validator";

export class PayrollWorkbookDto {
  @IsString() @MinLength(1) @MaxLength(180)
  name!: string;

  @IsOptional() @IsString() @Matches(/^[A-Z_][A-Z0-9_]{0,63}$/)
  keyword?: string;

  @IsString() @Matches(/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/)
  month!: string;

  @IsIn(["primary", "secondary"])
  kind!: "primary" | "secondary";

  @Type(() => Number) @IsInt() @Min(1) @Max(5000)
  headerRow!: number;

  @Type(() => Number) @IsInt() @Min(2) @Max(5000)
  firstRow!: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(2) @Max(5000)
  lastRow?: number;

  @IsString() @Matches(/^[A-Z]{1,2}$/)
  codeColumn!: string;

  @IsString() @Matches(/^[A-Z]{1,2}$/)
  nameColumn!: string;

  @IsString() @Matches(/^[A-Z]{1,2}$/)
  amountColumn!: string;

  @IsOptional() @IsString() @Matches(/^[A-Z]{1,2}$/)
  grossColumn?: string;
}

export class ConfirmPayrollWorkbookDto extends PayrollWorkbookDto {
  @IsString() @Matches(/^[a-f0-9]{64}$/)
  checksum!: string;
}
