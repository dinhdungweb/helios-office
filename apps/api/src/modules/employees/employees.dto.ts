import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { AccountAdminRole, AccountLifecycleStatus, EmployeeStatus } from "@prisma/client";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
  ValidateIf
} from "class-validator";
import { Type } from "class-transformer";
import { CreateEmployeeRecordsDto } from "../employee-records/employee-records.dto";
import { CreateSalaryProfileDto } from "../salary-profiles/salary-profiles.dto";
import {EmployeeCustomValuesDto} from "../employee-fields/employee-fields.dto";

export class CreateEmployeeAccountDto {
  @ApiPropertyOptional({ example: "dung.dd" })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiPropertyOptional({ example: "Welcome@123" })
  @IsOptional()
  @IsString()
  initialPassword?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  requirePasswordChange?: boolean;

  @ApiProperty({ example: "dungdd@helios.vn" })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: "0900000000" })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ enum: AccountAdminRole, default: AccountAdminRole.user })
  @IsOptional()
  @IsEnum(AccountAdminRole)
  adminRole?: AccountAdminRole;

  @ApiPropertyOptional({ enum: AccountLifecycleStatus, default: AccountLifecycleStatus.pending_activation })
  @IsOptional()
  @IsEnum(AccountLifecycleStatus)
  accountStatus?: AccountLifecycleStatus;

  @ApiPropertyOptional({ example: "grp-employees" })
  @IsOptional()
  @IsString()
  permissionGroupId?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  sendInviteEmail?: boolean;
}

export class CreateEmployeeContractDto {
  @ApiProperty({ example: "indefinite" })
  @IsString()
  type!: string;

  @ApiProperty({ example: "2026-07-20" })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional({ example: "2027-07-19" })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}

// Attaches a file already uploaded through /files (purpose employee_document) to a profile field.
export class AttachEmployeeDocumentDto {
  @ApiProperty({ example: "3f2c...", description: "StoredFile id returned by /files/presign + /files/:id/complete." })
  @IsString()
  fileId!: string;

  @ApiProperty({ example: "identityCardFront", description: "Profile form field the document belongs to." })
  @IsString()
  @MinLength(1)
  fieldName!: string;
}

export class EmployeeSignatureMetadataDto {
  @ApiProperty({ enum: ["created", "active"] })
  @IsIn(["created", "active"])
  state!: "created" | "active";

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  issuedOn?: string | null;
}

export class CreateEmployeeDto {
  @ApiProperty({ example: "HL-006" })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: "Mai Ngoc Linh" })
  @IsString()
  @MinLength(2)
  fullName!: string;

  @ApiPropertyOptional({ example: "HR Executive" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  title?: string;

  @ApiPropertyOptional({ example: "pos-hr-executive" })
  @IsOptional()
  @IsString()
  positionId?: string;

  @ApiPropertyOptional({ example: "title-staff" })
  @IsOptional()
  @IsString()
  jobTitleId?: string;

  @ApiProperty({ example: "dept-hr" })
  @IsString()
  departmentId!: string;

  @ApiPropertyOptional({ example: "emp-001" })
  @IsOptional()
  @IsString()
  managerId?: string;

  @ApiProperty({ example: "2026-07-10" })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional({ enum: EmployeeStatus, default: EmployeeStatus.active })
  @IsOptional()
  @IsEnum(EmployeeStatus)
  status?: EmployeeStatus;

  @ApiPropertyOptional({ example: "official" })
  @IsOptional()
  @IsString()
  employeeType?: string;

  @ApiPropertyOptional({ example: "2026-09-10" })
  @IsOptional()
  @IsDateString()
  officialStartDate?: string;

  @ApiPropertyOptional({ example: "https://cdn.helios.vn/avatar/hl-006.jpg" })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiPropertyOptional({ description: "Work email visible in the employee directory." })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  workEmail?: string;

  @ApiPropertyOptional({ description: "Work phone or internal extension visible in the employee directory." })
  @IsOptional()
  @Matches(/^\+?[0-9](?:[0-9 .()-]*[0-9])?$/)
  @MaxLength(32)
  workPhone?: string;

  @ApiPropertyOptional({ example: "HL-006" })
  @IsOptional()
  @IsString()
  attendanceCode?: string;

  @ApiPropertyOptional({ example: "app_and_device" })
  @IsOptional()
  @IsString()
  attendanceMode?: string;

  @ApiPropertyOptional({ example: "office-standard" })
  @IsOptional()
  @IsString()
  payrollTemplate?: string;

  @ApiPropertyOptional({ example: 26 })
  @IsOptional()
  @IsNumber()
  standardWorkdays?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID("4")
  minimumWageRegionId?: string | null;

  @ApiPropertyOptional({ description: "Cờ Ký số của hồ sơ; không tạo chứng thư hay ký hợp đồng." })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isDigitalContract?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  legalEntity?: string | null;

  @ApiPropertyOptional({ type: EmployeeSignatureMetadataDto, nullable: true, description: "Thông tin chữ ký số phục vụ lọc hồ sơ. Gửi null để xóa thông tin." })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EmployeeSignatureMetadataDto)
  signatureMetadata?: EmployeeSignatureMetadataDto | null;

  @ApiPropertyOptional({ type: "object", additionalProperties: true })
  @IsOptional()
  @IsObject()
  profileData?: Record<string, unknown>;

  @ApiPropertyOptional({ type: EmployeeCustomValuesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => EmployeeCustomValuesDto)
  customFields?: EmployeeCustomValuesDto;

  // Identity documents, bank accounts, relatives… stored encrypted with the new profile (Phase 4 task 6).
  @ApiPropertyOptional({ type: CreateEmployeeRecordsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateEmployeeRecordsDto)
  records?: CreateEmployeeRecordsDto;

  // PY-07: the "Thông tin lương và phụ cấp" groups of the form, each from its own date. Needs
  // permission.salary.manage over the department.
  @ApiPropertyOptional({ type: [CreateSalaryProfileDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => CreateSalaryProfileDto)
  salaryProfiles?: CreateSalaryProfileDto[];

  @ApiPropertyOptional({ type: CreateEmployeeContractDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateEmployeeContractDto)
  contract?: CreateEmployeeContractDto;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  createAccount?: boolean;

  @ApiPropertyOptional({ type: CreateEmployeeAccountDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateEmployeeAccountDto)
  account?: CreateEmployeeAccountDto;
}

export class UpdateEmployeeDto {
  @ApiPropertyOptional({
    type: "object", additionalProperties: true,
    description: "Chỉ các trường thay đổi trong hồ sơ. Gửi null để bỏ giá trị, không gửi cùng profileData.",
    example: { phone: "0901234567", birthDate: "1990-09-12", note: null, onboardingItem22: true }
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsObject()
  profileChanges?: Record<string, unknown>;

  @ApiPropertyOptional({ example: "HL-006" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  code?: string;

  @ApiPropertyOptional({ example: "Mai Ngoc Linh" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @ApiPropertyOptional({ example: "HR Executive" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  title?: string;

  @ApiPropertyOptional({ example: "pos-hr-executive", nullable: true })
  @IsOptional()
  @IsString()
  positionId?: string | null;

  @ApiPropertyOptional({ example: "title-staff", nullable: true })
  @IsOptional()
  @IsString()
  jobTitleId?: string | null;

  @ApiPropertyOptional({ example: "dept-hr" })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ example: "emp-001", nullable: true })
  @IsOptional()
  @IsString()
  managerId?: string | null;

  @ApiPropertyOptional({ example: "2026-07-10" })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ example: "2026-09-10", nullable: true })
  @IsOptional()
  @IsDateString()
  officialStartDate?: string | null;

  @ApiPropertyOptional({ example: "2026-12-31", nullable: true })
  @IsOptional()
  @IsDateString()
  endDate?: string | null;

  @ApiPropertyOptional({ enum: EmployeeStatus })
  @IsOptional()
  @IsEnum(EmployeeStatus)
  status?: EmployeeStatus;

  @ApiPropertyOptional({ example: "official" })
  @IsOptional()
  @IsString()
  employeeType?: string | null;

  @ApiPropertyOptional({ example: "https://cdn.helios.vn/avatar/hl-006.jpg", nullable: true })
  @IsOptional()
  @IsString()
  avatarUrl?: string | null;

  @ApiPropertyOptional({ description: "Work email visible in the employee directory.", nullable: true })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  workEmail?: string | null;

  @ApiPropertyOptional({ description: "Work phone or internal extension visible in the employee directory.", nullable: true })
  @IsOptional()
  @Matches(/^\+?[0-9](?:[0-9 .()-]*[0-9])?$/)
  @MaxLength(32)
  workPhone?: string | null;

  @ApiPropertyOptional({ example: "HL-006", nullable: true })
  @IsOptional()
  @IsString()
  attendanceCode?: string | null;

  @ApiPropertyOptional({ example: "app_and_device", nullable: true })
  @IsOptional()
  @IsString()
  attendanceMode?: string | null;

  @ApiPropertyOptional({ example: "office-standard", nullable: true })
  @IsOptional()
  @IsString()
  payrollTemplate?: string | null;

  @ApiPropertyOptional({ example: 26, nullable: true })
  @IsOptional()
  @IsNumber()
  standardWorkdays?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID("4")
  minimumWageRegionId?: string | null;

  @ApiPropertyOptional({ description: "Cờ Ký số của hồ sơ." })
  @ValidateIf((_object, value) => value !== undefined)
  @IsBoolean()
  isDigitalContract?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  legalEntity?: string | null;

  @ApiPropertyOptional({ type: EmployeeSignatureMetadataDto, nullable: true, description: "Thông tin chữ ký số phục vụ lọc hồ sơ. Gửi null để xóa thông tin." })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => EmployeeSignatureMetadataDto)
  signatureMetadata?: EmployeeSignatureMetadataDto | null;

  @ApiPropertyOptional({ type: "object", additionalProperties: true })
  @IsOptional()
  @IsObject()
  profileData?: Record<string, unknown>;

  @ApiPropertyOptional({ type: EmployeeCustomValuesDto })
  @ValidateIf((_object, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => EmployeeCustomValuesDto)
  customFields?: EmployeeCustomValuesDto;
}

export class LinkEmployeeAccountDto {
  @ApiPropertyOptional({ example: "acc-001", nullable: true })
  @IsOptional()
  @IsString()
  accountId?: string | null;
}

export class CreateDepartmentDto {
  @ApiPropertyOptional()
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100)
  code?: string;

  @ApiProperty({ example: "People Operations" })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: "dept-company", nullable: true })
  @IsOptional()
  @IsString()
  parentId?: string | null;

  @ApiPropertyOptional({ example: "emp-002", nullable: true })
  @IsOptional()
  @IsString()
  headId?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsString({each:true}) @MinLength(1,{each:true})
  supervisorIds?: string[];

  @ApiPropertyOptional({ enum: ["company", "branch", "department"], default: "department" })
  @IsOptional()
  @IsIn(["company", "branch", "department"])
  permissionStructure?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  departmentType?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  businessUnit?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isManagementUnit?: boolean;
}

export class UpdateDepartmentDto {
  @ApiPropertyOptional()
  @IsOptional() @IsString() @MinLength(1) @MaxLength(100)
  code?: string;

  @ApiPropertyOptional({ example: "People Operations" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional({ example: "dept-company", nullable: true })
  @IsOptional()
  @IsString()
  parentId?: string | null;

  @ApiPropertyOptional({ example: "emp-002", nullable: true })
  @IsOptional()
  @IsString()
  headId?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsString({each:true}) @MinLength(1,{each:true})
  supervisorIds?: string[];

  @ApiPropertyOptional({ enum: ["company", "branch", "department"] })
  @IsOptional()
  @IsIn(["company", "branch", "department"])
  permissionStructure?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  departmentType?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  businessUnit?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isManagementUnit?: boolean;
}

export class RestoreDepartmentDto {
  @ApiPropertyOptional({ description: "Replaces the code; empty keeps the current one." })
  @IsOptional() @IsString() @MaxLength(100)
  code?: string;

  @ApiPropertyOptional({ nullable: true, description: "New parent; null makes it top level, omitted keeps the current one." })
  @IsOptional() @IsString() @MaxLength(100)
  parentId?: string | null;
}

export class MoveDepartmentDto {
  @ApiProperty({ enum: ["up", "down"] })
  @IsIn(["up", "down"])
  direction!: "up" | "down";
}

export class CreateJobPositionDto {
  @ApiProperty({ example: "POS-HR" })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: "HR Executive" })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: "People Operations" })
  @IsOptional()
  @IsString()
  family?: string;

  @ApiPropertyOptional({ example: "Quan ly ho so nhan su va nghiep vu HRM." })
  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateJobPositionDto {
  @ApiPropertyOptional({ example: "POS-HR" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  code?: string;

  @ApiPropertyOptional({ example: "HR Executive" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional({ example: "People Operations" })
  @IsOptional()
  @IsString()
  family?: string | null;

  @ApiPropertyOptional({ example: "Quan ly ho so nhan su va nghiep vu HRM." })
  @IsOptional()
  @IsString()
  description?: string | null;
}

export class CreateJobLevelDto {
  @ApiProperty({ example: "Bậc 1" })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: "Cấp bậc khởi đầu." })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateWorkplaceDto {
  @ApiProperty({ example: "Văn phòng Hà Nội" })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: "123 Nguyễn Trãi" })
  @IsOptional()
  @IsString()
  addressLine?: string;

  @ApiPropertyOptional({ example: "Thanh Xuân, Hà Nội" })
  @IsOptional()
  @IsString()
  administrativeArea?: string;

  @ApiPropertyOptional({ example: "9d37433b-8bc2-483e-80b8-8aa732bd0fbb" })
  @IsOptional()
  @IsString()
  departmentId?: string;

  @ApiPropertyOptional({ example: "Văn phòng làm việc chính." })
  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateInternalPenaltyDto {
  @ApiProperty({ example: "Đi muộn" })
  @IsString()
  @MinLength(2)
  violation!: string;

  @ApiProperty({ example: 50000, minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  amount!: number;

  @ApiPropertyOptional({ example: "Áp dụng cho mỗi lần vi phạm." })
  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateWelfareBenefitDto {
  @ApiProperty({ example: "Thưởng sinh nhật" })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiProperty({ example: 500000, minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  amount!: number;

  @ApiPropertyOptional({ example: "Áp dụng cho nhân sự đang làm việc chính thức." })
  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateWelfarePackageItemDto {
  @ApiPropertyOptional({ example: "9d37433b-8bc2-483e-80b8-8aa732bd0fbb" })
  @IsOptional()
  @IsString()
  benefitId?: string;

  @ApiProperty({ example: 500000, minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  amount!: number;

  @ApiPropertyOptional({ example: "monthly" })
  @IsOptional()
  @IsString()
  paymentMethod?: string;
}

export class CreateWelfarePackageDto {
  @ApiProperty({ example: "Gói phúc lợi nhân viên chính thức" })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: "2026-08-01" })
  @IsOptional()
  @IsDateString()
  startDate?: string;

  @ApiPropertyOptional({ example: "2026-12-31" })
  @IsOptional()
  @IsDateString()
  endDate?: string;

  @ApiPropertyOptional({ example: "9d37433b-8bc2-483e-80b8-8aa732bd0fbb" })
  @IsOptional()
  @IsString()
  positionId?: string;

  @ApiPropertyOptional({ example: "9d37433b-8bc2-483e-80b8-8aa732bd0fbb" })
  @IsOptional()
  @IsString()
  jobTitleId?: string;

  @ApiPropertyOptional({ example: "9d37433b-8bc2-483e-80b8-8aa732bd0fbb" })
  @IsOptional()
  @IsString()
  jobLevelId?: string;

  @ApiPropertyOptional({ example: "Áp dụng cho nhân viên chính thức." })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ type: [CreateWelfarePackageItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateWelfarePackageItemDto)
  items!: CreateWelfarePackageItemDto[];
}

export class CreateJobTitleDto {
  @ApiProperty({ example: "TTL-MGR" })
  @IsString()
  @MinLength(2)
  code!: string;

  @ApiProperty({ example: "Truong phong" })
  @IsString()
  @MinLength(2)
  name!: string;

  @ApiPropertyOptional({ example: 70 })
  @IsOptional()
  @IsInt()
  @Min(0)
  rank?: number;

  @ApiPropertyOptional({ example: "9d37433b-8bc2-483e-80b8-8aa732bd0fbb" })
  @IsOptional()
  @IsString()
  levelId?: string;

  @ApiPropertyOptional({ example: "Quan ly phong ban va phe duyet nghiep vu trong bo phan." })
  @IsOptional()
  @IsString()
  description?: string;
}

export class UpdateJobTitleDto {
  @ApiPropertyOptional({ example: "TTL-MGR" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  code?: string;

  @ApiPropertyOptional({ example: "Truong phong" })
  @IsOptional()
  @IsString()
  @MinLength(2)
  name?: string;

  @ApiPropertyOptional({ example: 70 })
  @IsOptional()
  @IsInt()
  @Min(0)
  rank?: number;

  @ApiPropertyOptional({ example: "9d37433b-8bc2-483e-80b8-8aa732bd0fbb", nullable: true })
  @IsOptional()
  @IsString()
  levelId?: string | null;

  @ApiPropertyOptional({ example: "Quan ly phong ban va phe duyet nghiep vu trong bo phan." })
  @IsOptional()
  @IsString()
  description?: string | null;
}

// HR-12 → HR-16: editing the catalogs. Every field optional; `status` archives or brings back.
export class UpdateJobLevelDto extends PartialType(CreateJobLevelDto) {
  @ApiPropertyOptional({ enum: ["active", "archived"] }) @IsOptional() @IsIn(["active", "archived"]) status?: "active" | "archived";
}

export class UpdateWorkplaceDto extends PartialType(CreateWorkplaceDto) {
  @ApiPropertyOptional({ enum: ["active", "archived"] }) @IsOptional() @IsIn(["active", "archived"]) status?: "active" | "archived";
}

export class UpdateInternalPenaltyDto extends PartialType(CreateInternalPenaltyDto) {
  @ApiPropertyOptional({ enum: ["active", "archived"] }) @IsOptional() @IsIn(["active", "archived"]) status?: "active" | "archived";
}

export class UpdateWelfareBenefitDto extends PartialType(CreateWelfareBenefitDto) {
  @ApiPropertyOptional({ enum: ["active", "archived"] }) @IsOptional() @IsIn(["active", "archived"]) status?: "active" | "archived";
}

// `items`, when given, replace the package's items.
export class UpdateWelfarePackageDto extends PartialType(CreateWelfarePackageDto) {
  @ApiPropertyOptional({ enum: ["active", "archived"] }) @IsOptional() @IsIn(["active", "archived"]) status?: "active" | "archived";
}
