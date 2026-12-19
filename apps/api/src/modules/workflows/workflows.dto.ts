import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsISO8601, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";

const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/;

export class WorkflowTemplateListQueryDto {
  @ApiPropertyOptional({ enum: ["active", "paused", "all"] })
  @IsOptional() @IsIn(["active", "paused", "all"])
  status?: "active" | "paused" | "all";

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100)
  q?: string;
}

export class WorkflowTemplateWriteDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50)
  code?: string;

  @ApiProperty() @IsString() @MinLength(1) @MaxLength(200)
  name!: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200)
  groupName?: string;

  @ApiProperty({ enum: ["active", "paused"] }) @IsIn(["active", "paused"])
  status!: "active" | "paused";

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500)
  description?: string;

  @ApiProperty({ description: "Form, manager, followers and steps; checked by normalizeWorkflowDefinition." }) @IsObject()
  definition!: Record<string, unknown>;

  @ApiPropertyOptional({ description: "Required when updating: the version that was read." })
  @IsOptional() @Type(() => Number) @IsInt() @Min(1)
  version?: number;
}

export class WorkflowTemplateStatusDto {
  @ApiProperty({ enum: ["active", "paused"] }) @IsIn(["active", "paused"])
  status!: "active" | "paused";

  @ApiProperty() @Type(() => Number) @IsInt() @Min(1)
  version!: number;
}

export class WorkflowVersionQueryDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1)
  version!: number;
}

export class WorkflowOptionsQueryDto {
  @ApiProperty({ enum: ["employee", "department", "template", "task"] }) @IsIn(["employee", "department", "template", "task"])
  type!: "employee" | "department" | "template" | "task";

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: "Comma separated ids to resolve to names." })
  @IsOptional() @IsString() @MaxLength(5000)
  ids?: string;
}

export class WorkflowRunListQueryDto {
  @ApiPropertyOptional({ enum: ["all", "running", "completed", "cancelled"] })
  @IsOptional() @IsIn(["all", "running", "completed", "cancelled"])
  status?: "all" | "running" | "completed" | "cancelled";

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100)
  q?: string;

  @ApiPropertyOptional() @IsOptional() @Matches(ID)
  templateId?: string;

  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100000)
  page?: number;
}

export class WorkflowRunCreateDto {
  @ApiProperty() @Matches(ID)
  templateId!: string;

  @ApiProperty() @IsString() @MinLength(1) @MaxLength(300)
  title!: string;

  @ApiPropertyOptional({ description: "Start time (ISO 8601); defaults to now." })
  @IsOptional() @IsISO8601({ strict: true })
  startAt?: string;

  @ApiPropertyOptional() @IsOptional() @Matches(ID)
  managerId?: string;

  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @Matches(ID, { each: true })
  followerIds?: string[];

  @ApiPropertyOptional({ description: "Form values keyed by field id; required fields may wait for the form update." }) @IsOptional() @IsObject()
  formValues?: Record<string, unknown>;

  @ApiPropertyOptional({ description: "Typed code, accepted when the settings allow editing it (WF-13)." })
  @IsOptional() @IsString() @MaxLength(60)
  code?: string;
}

export class WorkflowCodePolicyDto {
  @ApiProperty() @IsBoolean()
  enabled!: boolean;

  @ApiProperty({ example: "{process_code}_{count,4}" }) @IsString() @MinLength(1) @MaxLength(60)
  pattern!: string;

  @ApiProperty() @Type(() => Number) @IsInt() @Min(0) @Max(1_999_999_999)
  next!: number;

  @ApiProperty() @IsBoolean()
  allowManual!: boolean;
}

// WF-13: "Cài đặt quy trình".
export class WorkflowSettingsDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMaxSize(500) @Matches(ID, { each: true })
  creatorIds!: string[];

  @ApiProperty({ type: WorkflowCodePolicyDto }) @ValidateNested() @Type(() => WorkflowCodePolicyDto)
  code!: WorkflowCodePolicyDto;

  @ApiProperty() @IsBoolean()
  allowRevokeSigning!: boolean;
}

export class WorkflowRunFormDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1)
  version!: number;

  @ApiProperty({ description: "Form values keyed by field id." }) @IsObject()
  formValues!: Record<string, unknown>;
}

export class WorkflowTaskActionDto {
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1)
  version!: number;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000)
  note?: string;
}
