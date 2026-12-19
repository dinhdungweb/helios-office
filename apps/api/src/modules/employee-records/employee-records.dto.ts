import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, ValidateIf, ValidateNested } from "class-validator";

// Phase 4 task 3: personal records of an employee (docs/design/employee-profile-contract.md §4.1–4.4).
const DATE = /^\d{4}-\d{2}-\d{2}$/;
// Digits and letters, with the separators people type (spaces, dots, dashes).
const NUMBER = /^[0-9A-Za-z][0-9A-Za-z .\-/]{2,39}$/;

export const IDENTITY_KINDS = ["national_id", "passport", "visa", "work_permit"] as const;
export const RELATIONS = ["father", "mother", "spouse", "child", "sibling", "other"] as const;
export const QUALIFICATION_KINDS = ["education", "certificate"] as const;

class IdentityPicturesDto {
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID("4") frontFileId?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID("4") backFileId?: string | null;
}

export class IdentityDocumentDto extends IdentityPicturesDto {
  @ApiProperty({ enum: IDENTITY_KINDS }) @IsIn(IDENTITY_KINDS) kind!: (typeof IDENTITY_KINDS)[number];
  @ApiProperty({ example: "001203004567" }) @Matches(NUMBER, { message: "Số giấy tờ chỉ gồm chữ, số (3–40 ký tự)." }) number!: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) issuedDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) issuedPlace?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) expiryDate?: string;
  @ApiPropertyOptional({ description: "Passport type, visa category…" }) @IsOptional() @IsString() @MaxLength(100) subType?: string;
}

// The number may be left out to keep the stored one.
export class UpdateIdentityDocumentDto extends PartialType(IdentityDocumentDto) {}

// null clears a number, a missing field keeps it.
export class TaxInsuranceDto {
  @ApiPropertyOptional({ nullable: true, example: "8012345678" }) @IsOptional() @ValidateIf((_, value) => value !== null) @Matches(NUMBER) taxCode?: string | null;
  @ApiPropertyOptional({ nullable: true, example: "7912345678" }) @IsOptional() @ValidateIf((_, value) => value !== null) @Matches(NUMBER) socialInsuranceNumber?: string | null;
}

export class BankAccountDto {
  @ApiPropertyOptional({ description: "Existing account: omit accountNumber to keep it." }) @IsOptional() @IsString() id?: string;
  @ApiProperty({ example: "Vietcombank" }) @IsString() @MinLength(2) @MaxLength(200) bankName!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) bankBranch?: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) accountName!: string;
  @ApiPropertyOptional({ example: "0123456789" }) @IsOptional() @Matches(/^[0-9][0-9 .-]{4,39}$/, { message: "Số tài khoản chỉ gồm chữ số." }) accountNumber?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPrimary?: boolean;
}

class BankAccountVersionDto {
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(128) id!: string;
  @ApiProperty({ format: "date-time" })
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  updatedAt!: string;
}

export class BankAccountsDto {
  @ApiPropertyOptional({ type: [BankAccountVersionDto], description: "Phiên bản của toàn bộ tài khoản khi mở hồ sơ, kể cả dòng đã bỏ." })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => BankAccountVersionDto)
  expectedVersions?: BankAccountVersionDto[];

  @ApiProperty({ type: [BankAccountDto] })
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => BankAccountDto)
  accounts!: BankAccountDto[];
}

export class RelativeDto extends IdentityPicturesDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(200) fullName!: string;
  @ApiProperty({ enum: RELATIONS }) @IsIn(RELATIONS) relation!: (typeof RELATIONS)[number];
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) birthDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) occupation?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(512) permanentAddress?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(512) temporaryAddress?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsString() @MaxLength(512) currentAddress?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_, value) => value !== null) @Matches(NUMBER) identityNumber?: string | null;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @ValidateIf((_, value) => value !== null) @Matches(NUMBER) taxCode?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDependent?: boolean;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) dependentFrom?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) dependentTo?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class UpdateRelativeDto extends PartialType(RelativeDto) {}

export class QualificationDto {
  @ApiPropertyOptional({nullable:true}) @IsOptional() @IsUUID("4") certificateTypeId?:string|null;
  @ApiProperty({ enum: QUALIFICATION_KINDS }) @IsIn(QUALIFICATION_KINDS) kind!: (typeof QUALIFICATION_KINDS)[number];
  @ApiProperty({ example: "Cử nhân Quản trị kinh doanh" }) @IsString() @MinLength(2) @MaxLength(300) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) institution?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) major?: string;
  @ApiPropertyOptional({ example: "Đại học" }) @IsOptional() @IsString() @MaxLength(100) level?: string;
  @ApiPropertyOptional({ example: "Khá" }) @IsOptional() @IsString() @MaxLength(100) grade?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) number?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) fromDate?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) toDate?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) expiryDate?: string;
  @ApiPropertyOptional({ nullable: true }) @IsOptional() @IsUUID("4") attachmentFileId?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class UpdateQualificationDto extends PartialType(QualificationDto) {}

export class ExperienceDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(300) company!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) position?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) fromDate?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) toDate?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(5000) description?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) referencePhone?: string;
}

export class UpdateExperienceDto extends PartialType(ExperienceDto) {}

// Phase 4 task 6: the records typed in the "Thêm hồ sơ" form, sent with POST /employees and stored
// (encrypted) together with the new profile.
export class CreateEmployeeRecordsDto {
  @ApiPropertyOptional({ type: [IdentityDocumentDto] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => IdentityDocumentDto) identityDocuments?: IdentityDocumentDto[];
  @ApiPropertyOptional({ example: "8012345678" }) @IsOptional() @Matches(NUMBER, { message: "Mã số thuế chỉ gồm chữ, số (3–40 ký tự)." }) taxCode?: string;
  @ApiPropertyOptional({ example: "7912345678" }) @IsOptional() @Matches(NUMBER, { message: "Số sổ BHXH chỉ gồm chữ, số (3–40 ký tự)." }) socialInsuranceNumber?: string;
  @ApiPropertyOptional({ type: [BankAccountDto] }) @IsOptional() @IsArray() @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => BankAccountDto) bankAccounts?: BankAccountDto[];
  @ApiPropertyOptional({ type: [RelativeDto] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => RelativeDto) relatives?: RelativeDto[];
  @ApiPropertyOptional({ type: [QualificationDto] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => QualificationDto) qualifications?: QualificationDto[];
  @ApiPropertyOptional({ type: [ExperienceDto] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @ValidateNested({ each: true }) @Type(() => ExperienceDto) experiences?: ExperienceDto[];
}
