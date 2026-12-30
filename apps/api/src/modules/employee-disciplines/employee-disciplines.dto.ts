import { EmployeeDisciplineExecution } from "@prisma/client";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested, IsDateString, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min } from "class-validator";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export class CreateEmployeeDisciplineDto {
  @ApiProperty({ format: "uuid" }) @IsUUID()
  penaltyId!: string;

  @ApiProperty({ example: "KL-2026-001" })
  @Transform(({ value }) => typeof value === "string" ? value.trim() : value)
  @IsString() @IsNotEmpty() @MaxLength(80)
  decisionNumber!: string;

  @ApiProperty({ example: "2026-12-01" }) @Matches(datePattern) @IsDateString({ strict: true })
  decisionDate!: string;

  @ApiProperty({ example: "2026-12-01" }) @Matches(datePattern) @IsDateString({ strict: true })
  effectiveDate!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120)
  issuingAuthority?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000)
  reason?: string;

  @ApiPropertyOptional({ description: "Whole VND." }) @IsOptional() @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER)
  compensation?: number;

  @ApiPropertyOptional({ enum: EmployeeDisciplineExecution }) @IsOptional() @IsEnum(EmployeeDisciplineExecution)
  execution?: EmployeeDisciplineExecution;
}

export class InternalDisciplineRowDto {
  @ApiProperty({format:"uuid"}) @IsUUID() penaltyId!: string;
  @ApiProperty({format:"date"}) @Matches(datePattern) @IsDateString({strict:true}) date!:string;
  @ApiProperty() @IsInt() @Min(1) @Max(Number.MAX_SAFE_INTEGER) compensation!:number;
  @ApiProperty({enum: EmployeeDisciplineExecution}) @IsEnum(EmployeeDisciplineExecution) execution!:EmployeeDisciplineExecution;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) reason?:string;
}
export class CreateInternalDisciplinesDto {
  @ApiProperty({format:"uuid"}) @IsUUID("4") batchId!:string;
  @ApiProperty({type:[InternalDisciplineRowDto]}) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100)
  @ValidateNested({each:true}) @Type(()=>InternalDisciplineRowDto) rows!:InternalDisciplineRowDto[];
}
