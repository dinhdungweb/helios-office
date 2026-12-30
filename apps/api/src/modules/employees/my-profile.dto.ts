import { Transform } from "class-transformer";
import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";

const trim = ({ value }: { value: unknown }) => typeof value === "string" ? value.trim() : value;

export class UpdateMyContactDto {
  @IsOptional() @Transform(trim) @IsString() @Matches(/^(?:[+0-9(). -]{7,32})?$/)
  phone?: string | null;

  @IsOptional() @Transform(({ value }) => typeof value === "string" ? value.trim() || null : value) @IsEmail() @MaxLength(254)
  personalEmail?: string | null;

  @IsOptional() @Transform(trim) @IsString() @MaxLength(500)
  currentAddress?: string | null;
}

export const PROFILE_CHANGE_FIELDS = [
  "fullName", "birthDate", "gender", "maritalStatus", "birthPlace", "hometown", "permanentAddress",
  "nationality", "ethnicity", "religion", "departmentId", "positionId", "jobTitleId",
  "taxCode", "socialInsuranceNumber", "documentNumber", "bankAccountNumber",
  "bloodPressure", "heartRate", "bloodType", "height", "weight", "relative", "education", "nationalId"
] as const;

export type ProfileChangeField = typeof PROFILE_CHANGE_FIELDS[number];

export class ProfileChangeDto {
  @IsIn(PROFILE_CHANGE_FIELDS)
  field!: ProfileChangeField;

  @Transform(trim) @IsString() @MaxLength(6000)
  value!: string;

  @IsOptional() @IsString() @MaxLength(80)
  recordId?: string;

  @Transform(trim) @IsString() @Matches(/\S/, { message: "Hãy nhập lý do cập nhật." }) @MaxLength(1000)
  reason!: string;
}
