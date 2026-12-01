import { Transform } from "class-transformer";
import { IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";

const trim = ({ value }: { value: unknown }) => typeof value === "string" ? value.trim() : value;

export class CreateContractTemplateDto {
  @Transform(trim) @IsString() @Matches(/\S/) @MaxLength(160)
  name!: string;

  @IsOptional() @IsString() @MaxLength(80)
  contractTypeId?: string;

  @IsOptional() @IsIn(["active", "archived"])
  status?: "active" | "archived";
}

export class UpdateContractTemplateDto {
  @IsOptional() @Transform(trim) @IsString() @Matches(/\S/) @MaxLength(160)
  name?: string;

  @IsOptional() @IsString() @MaxLength(80)
  contractTypeId?: string;

  @IsOptional() @IsIn(["active", "archived"])
  status?: "active" | "archived";
}

export class RenderContractDto {
  @IsString() @Matches(/^[\w-]+$/) @MaxLength(80)
  templateId!: string;
}
