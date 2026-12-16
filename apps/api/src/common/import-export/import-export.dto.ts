import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsUUID, IsBoolean, IsObject, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class CreateImportDto {
  @ApiProperty({ example: "job_positions", description: "Import type, see GET /imports/types." })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  type!: string;

  @ApiProperty({ description: "A completed upload with purpose import_file and ownerId = your account id." })
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  fileId!: string;

  @ApiPropertyOptional({ example: { fromRow: 2, toRow: 100, mapping: [{ field: "code", column: "A" }] }, description: "Mapping imports only: which rows to read and the column of each field." })
  @IsOptional()
  @IsObject()
  options?: Record<string, unknown>;
}

export class CommitImportDto {
  @ApiPropertyOptional({ default: false, description: "Import the valid rows even though some rows have errors." })
  @IsOptional()
  @IsBoolean()
  skipInvalid?: boolean;
}

export class RemoveExportsDto {
  @ApiProperty({ type: [String], minItems: 1, maxItems: 100, uniqueItems: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsUUID("4", { each: true })
  ids!: string[];
}

export class CreateExportDto {
  @ApiProperty({ example: "employees", description: "Export type, see GET /exports/types." })
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  type!: string;

  @ApiPropertyOptional({ example: { status: "active" }, description: "Filters understood by the export type." })
  @IsOptional()
  @IsObject()
  params?: Record<string, unknown>;
}
