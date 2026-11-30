import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { REQUEST_TYPES } from "../approvals/engine/request-types";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// AU-21: delegation of approvals while away (docs/design/approval-engine.md §5.8).

export class DelegationQueryDto {
  @ApiPropertyOptional({ enum: ["mine", "all"], description: "mine = given or received by me; all = everyone (approval admins)." })
  @IsOptional()
  @IsIn(["mine", "all"])
  scope?: "mine" | "all";

  @ApiPropertyOptional({ enum: ["active", "ended", "cancelled"] })
  @IsOptional()
  @IsIn(["active", "ended", "cancelled"])
  status?: "active" | "ended" | "cancelled";
}

export class CandidateQueryDto {
  @ApiPropertyOptional({ description: "Part of a name or employee code." }) @IsOptional() @IsString() @MaxLength(100) q?: string;
}

export class CreateDelegationDto {
  @ApiPropertyOptional({ description: "Who delegates. Defaults to me; someone else needs permission.approvals.manage." })
  @IsOptional()
  @IsString()
  delegatorId?: string;

  @ApiProperty({ description: "Who approves in their place." }) @IsString() delegateId!: string;
  @ApiProperty({ example: "2026-12-01" }) @Matches(DATE) fromDate!: string;
  @ApiProperty({ example: "2026-12-05" }) @Matches(DATE) toDate!: string;

  @ApiPropertyOptional({ enum: REQUEST_TYPES, isArray: true, description: "Empty = every request type." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(REQUEST_TYPES.length)
  @IsIn(REQUEST_TYPES, { each: true })
  requestTypes?: string[];

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class UpdateDelegationDto {
  @ApiPropertyOptional() @IsOptional() @IsString() delegateId?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) fromDate?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) toDate?: string;

  @ApiPropertyOptional({ enum: REQUEST_TYPES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(REQUEST_TYPES.length)
  @IsIn(REQUEST_TYPES, { each: true })
  requestTypes?: string[];

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;

  @ApiPropertyOptional({ enum: ["ended"], description: "ended = stop the delegation today." })
  @IsOptional()
  @IsIn(["ended"])
  status?: "ended";
}
