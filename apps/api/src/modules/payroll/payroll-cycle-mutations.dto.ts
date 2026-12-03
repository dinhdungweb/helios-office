import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";

export class RenameCycleDto {
  @IsString() @MinLength(1) @MaxLength(180)
  name!: string;
}

export class UpdatePayrollItemDto {
  @IsString() @Matches(/^-?\d{1,15}(\.\d{1,4})?$/)
  net!: string;
}

export class PayrollMemberOptionsDto {
  @IsOptional() @IsString() @MaxLength(120)
  q?: string;
}

export class RemovePayrollMembersDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5000) @ArrayUnique()
  @IsString({ each: true }) @Matches(/\S/, { each: true }) @MaxLength(100, { each: true })
  employeeIds!: string[];
}

export class AddPayrollMembersDto {
  @IsIn(["employees", "filters"])
  mode!: "employees" | "filters";

  @IsOptional() @IsIn(["all", "any"])
  match?: "all" | "any";

  @IsOptional() @IsArray() @ArrayUnique() @ArrayMaxSize(500) @IsString({ each: true }) @MaxLength(100, { each: true })
  employeeIds?: string[];

  @IsOptional() @IsArray() @ArrayUnique() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(80, { each: true })
  departmentIds?: string[];

  @IsOptional() @IsArray() @ArrayUnique() @ArrayMaxSize(100) @IsString({ each: true }) @MaxLength(80, { each: true })
  positionIds?: string[];
}
export class LockPayrollCycleDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
