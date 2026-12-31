import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsObject, IsOptional, IsString, ValidateNested, Matches, Max, MaxLength, Min, MinLength } from "class-validator";
import { ListQueryDto } from "../../common/pagination/list-query";
import { REQUEST_TYPES, type RequestType } from "../approvals/engine/request-types";

const STATUSES = ["draft", "pending", "returned", "approved", "rejected", "cancelled"] as const;
export const REQUEST_BOXES = ["mine", "to_approve", "processed", "following", "department", "all"] as const;
export type RequestBox = (typeof REQUEST_BOXES)[number];

export class CreateRequestDto {
  @ApiProperty({ enum: REQUEST_TYPES, example: "leave" })
  @IsIn(REQUEST_TYPES)
  type!: RequestType;

  @ApiProperty({ description: "Type-specific data, checked by the type's handler.", example: { leaveTypeCode: "annual", ranges: [{ fromDate: "2026-12-01", toDate: "2026-12-01" }] } })
  @IsObject()
  payload!: Record<string, unknown>;

  @ApiPropertyOptional({ description: "Send for approval right away instead of saving a draft.", default: false })
  @IsOptional()
  @IsBoolean()
  submit?: boolean;

  @ApiPropertyOptional({ description: "People who follow the request (\"Đối tượng liên quan\")." })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  followerIds?: string[];
}

export class CreateOnBehalfDto extends CreateRequestDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @IsString({ each: true })
  employeeIds!: string[];
}

export class RequestLabelsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  labelIds!: string[];
}

export class SubmitOnBehalfDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @IsString({ each: true })
  requestIds!: string[];
}

export class UpdateRequestDto {
  @ApiProperty()
  @IsObject()
  payload!: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  followerIds?: string[];

  @ApiPropertyOptional({ description: "Version the editor saw; a newer one means someone else changed it." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;
}

export class RequestListQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ enum: ["1"], description: "Include progress through the current workflow round." })
  @IsOptional()
  @IsIn(["1"])
  progress?: "1";

  @ApiPropertyOptional({ enum: REQUEST_BOXES, default: "mine" })
  @IsOptional()
  @IsIn(REQUEST_BOXES)
  box?: RequestBox;

  @ApiPropertyOptional({ enum: REQUEST_TYPES })
  @IsOptional()
  @IsIn(REQUEST_TYPES)
  type?: RequestType;

  @IsOptional() @IsIn(["1", "rows"])
  workspace?: "1" | "rows";

  @IsOptional() @Type(() => Number) @IsInt() @Min(1900) @Max(9998)
  year?: number;

  // LV-40: label ids, comma separated; "all" wants every one of them.
  @IsOptional() @Transform(({ value }) => typeof value === "string" ? value.split(",").filter(Boolean) : value) @IsArray() @ArrayMaxSize(100) @IsString({ each: true })
  labels?: string[];

  @IsOptional() @IsIn(["any", "all"])
  labelMatch?: "any" | "all";

  @IsOptional() @IsIn(["not_approved"])
  statusGroup?: "not_approved";

  @IsOptional() @IsString() @MaxLength(160)
  department?: string;

  @IsOptional() @IsString() @MaxLength(160)
  position?: string;

  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true })
  created?: string;

  @ApiPropertyOptional({ enum: STATUSES })
  @IsOptional()
  @IsIn(STATUSES)
  status?: (typeof STATUSES)[number];

  @ApiPropertyOptional({ example: "2026-12-01", description: "Requests overlapping [from, to]." })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;

  @ApiPropertyOptional({ example: "2026-12-31" })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}

export class ReasonDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class OvertimeRecordingRowDto {
  @IsDateString({ strict: true })
  date!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  fromTime!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  toTime!: string;

  @IsIn(["work", "leave"])
  compensationMode!: "work" | "leave";
}

export class RequestApprovalInputDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => OvertimeRecordingRowDto)
  overtime!: OvertimeRecordingRowDto[];
}

export class DecisionDto extends ReasonDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => RequestApprovalInputDto)
  approvalInput?: RequestApprovalInputDto;
  @ApiProperty({ enum: ["approve", "reject"] })
  @IsIn(["approve", "reject"])
  action!: "approve" | "reject";

  @ApiPropertyOptional({ description: "Request version the approver saw." })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;
}

export class ReturnDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version?: number;
}

export class CommentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50000)
  bodyHtml?: string;
}

export class FinalRequestDecisionDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => RequestApprovalInputDto)
  approvalInput?: RequestApprovalInputDto;
  @IsIn(["approve", "reject"])
  action!: "approve" | "reject";

  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class ForwardApprovalDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  employeeId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}

export class BulkApprovalItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  stepId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;
}

export class BulkApprovalDto extends ReasonDto {
  @IsIn(["approve", "reject"])
  action!: "approve" | "reject";

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => BulkApprovalItemDto)
  items!: BulkApprovalItemDto[];
}

export class RequestFollowersDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(80, { each: true })
  employeeIds!: string[];

  @Type(() => Number)
  @IsInt()
  @Min(1)
  version!: number;
}
