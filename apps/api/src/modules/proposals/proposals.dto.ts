import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";

export const PROPOSAL_KINDS = ["purchase", "advance", "payment", "other"] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];

export class ProposalItemDto {
  @ApiProperty({ example: "Laptop Dell Latitude" }) @IsString() @MinLength(1) @MaxLength(300) name!: string;
  @ApiProperty({ example: 2 }) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(1_000_000) quantity!: number;
  @ApiProperty({ example: 18500000, description: "VND per unit." }) @Type(() => Number) @IsNumber({ maxDecimalPlaces: 0 }) @Min(0) @Max(100_000_000_000) unitPrice!: number;
  @ApiPropertyOptional({ example: "cái" }) @IsOptional() @IsString() @MaxLength(30) unit?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

// LV-23: general proposal (purchase, cash advance, payment, other) — POST /requests { type: "proposal" }.
export class ProposalPayloadDto {
  @ApiProperty({ enum: PROPOSAL_KINDS }) @IsIn(PROPOSAL_KINDS) kind!: ProposalKind;
  @ApiProperty({ example: "Mua laptop cho nhân viên mới" }) @IsString() @MinLength(3) @MaxLength(200) title!: string;

  @ApiProperty({ type: [ProposalItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => ProposalItemDto)
  items!: ProposalItemDto[];

  @ApiPropertyOptional({ example: "2026-12-15", description: "When the money / goods are needed." }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) neededBy?: string;
  @ApiPropertyOptional({ description: "Who is paid (payment), or the supplier (purchase)." }) @IsOptional() @IsString() @MaxLength(300) payee?: string;
  @ApiPropertyOptional({ description: "Bank account / payment details." }) @IsOptional() @IsString() @MaxLength(500) paymentDetails?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
}
