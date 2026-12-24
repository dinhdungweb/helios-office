import { Transform } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CreateContractTemplateDto {
  @Transform(trim)
  @IsString()
  @Matches(/\S/)
  @MaxLength(160)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  contractTypeId?: string;
  @IsOptional()
  @IsIn(["contract", "appendix", "both"])
  target?: "contract" | "appendix" | "both";
  @IsOptional()
  @IsIn(["true", "false"])
  signing?: string;
  @IsOptional()
  @IsString()
  @MaxLength(12000)
  audience?: string;
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsIn(["active", "archived"])
  status?: "active" | "archived";
}

export class UpdateContractTemplateDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Matches(/\S/)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  contractTypeId?: string;
  @IsOptional()
  @IsIn(["contract", "appendix", "both"])
  target?: "contract" | "appendix" | "both";
  @IsOptional()
  @IsIn(["true", "false"])
  signing?: string;
  @IsOptional()
  @IsString()
  @MaxLength(12000)
  audience?: string;
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @IsOptional()
  @IsIn(["active", "archived"])
  status?: "active" | "archived";
}

export class RenderContractDto {
  @IsString()
  @Matches(/^[\w-]+$/)
  @MaxLength(80)
  templateId!: string;
}

export class DocumentDto {
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(49)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  @Matches(/^[\w-]+$/, { each: true })
  additionalIds?: string[];

  @IsString() @Matches(/^[\w-]+$/) @MaxLength(80) contractId!: string;
  @IsIn(["word", "pdf", "preview"]) format!: "word" | "pdf" | "preview";
}
export class TemplateExportDto {
  @IsString() @MaxLength(80000) @Matches(/^[a-zA-Z0-9_,-]+$/) ids!: string;
}
