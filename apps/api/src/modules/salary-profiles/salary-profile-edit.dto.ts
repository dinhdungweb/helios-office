import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsObject, IsString, Matches, ValidateIf, ValidateNested } from "class-validator";
import { CreateSalaryProfileDto } from "./salary-profiles.dto";

// Amounts and sources are immutable. A replacement always has a new id, while
// inserting a later period or scheduling termination can change the end date.
class PeriodVersion {
  @ApiProperty() @Matches(/^[\w-]{1,128}$/) id!: string;
  @ApiProperty({ type: String, nullable: true })
  @ValidateIf((_, value) => value !== null)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  effectiveTo!: string | null;
}

class EditedGroup extends CreateSalaryProfileDto {
  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @Matches(/^[\w-]{1,128}$/)
  replacesId?: string;

  @ApiPropertyOptional({ type: [String] })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray() @ArrayUnique() @ArrayMaxSize(30) @Matches(/^[\w-]{1,128}$/, { each: true })
  removedLineIds?: string[];
}

export class EditSalaryProfilesDto {
  @ApiProperty({ type: [PeriodVersion] })
  @IsArray() @ArrayMaxSize(500) @IsObject({ each: true })
  @Type(() => PeriodVersion) @ValidateNested({ each: true })
  expectedVersions!: PeriodVersion[];

  @ApiProperty({ type: [String] })
  @IsArray() @ArrayMaxSize(100) @ArrayUnique() @IsString({ each: true })
  @Matches(/^[\w-]{1,128}$/, { each: true })
  retireIds!: string[];

  @ApiProperty({ type: [EditedGroup] })
  @IsArray() @ArrayMaxSize(100) @IsObject({ each: true })
  @Type(() => EditedGroup) @ValidateNested({ each: true })
  groups!: EditedGroup[];
}
