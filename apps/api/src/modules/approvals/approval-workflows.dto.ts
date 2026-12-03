import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, Matches, MinLength } from "class-validator";
import { REQUEST_WORKFLOW_TYPES } from "./engine/request-types";

export class CreateApprovalWorkflowDto {
  @ApiPropertyOptional({ example: "QD-001" })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiProperty({ example: "Quyết định" })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty({ enum: ["draft", "active", "archived"], example: "active" })
  @IsIn(["draft", "active", "archived"])
  status!: "draft" | "active" | "archived";

  @ApiProperty({ example: "decision" })
  @IsString()
  @MinLength(2)
  objectType!: string;

  @ApiPropertyOptional({ example: "all" })
  @IsOptional()
  @IsString()
  subObject?: string;

  @ApiPropertyOptional({ isArray: true, enum: REQUEST_WORKFLOW_TYPES, description: "For the requests object. Empty applies to all request form types." })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(REQUEST_WORKFLOW_TYPES, { each: true })
  requestTypes?: string[];

  @ApiPropertyOptional({ type: [String], description: "Employees, departments, positions or titles allowed to decide the entire request." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @Matches(/^(?:(?:department|position|title):)?[\w-]{1,80}$/, { each: true })
  supremeApprovers?: string[];

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  versionMode?: boolean;

  @ApiPropertyOptional({ example: "workflow" })
  @IsOptional()
  @IsString()
  approvalType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  followerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showFlowInObject?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowAttachmentsAfterApproved?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowDocumentChangesAfterApproved?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowDiscussionAfterApproved?: boolean;

  @ApiPropertyOptional({ enum: ["auto_approve", "auto_reject", "substitute", "none"] })
  @IsOptional()
  @IsIn(["auto_approve", "auto_reject", "substitute", "none"])
  overdueAction?: string;

  @ApiProperty({ example: { nodes: [{ id: "start", type: "start" }], edges: [] } })
  @IsObject()
  flowDefinition!: Record<string, unknown>;
}

export class UpdateApprovalWorkflowDto extends PartialType(CreateApprovalWorkflowDto) {}
