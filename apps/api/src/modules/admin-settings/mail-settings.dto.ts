import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";

export const providers = {
  "Helios Office": ["", 0, "none"],
  Gmail: ["smtp.gmail.com", 465, "ssl"],
  "Yahoo Mail": ["smtp.mail.yahoo.com", 465, "ssl"],
  Outlook: ["outlook.office365.com", 587, "starttls"],
  Office365: ["smtp.office365.com", 587, "starttls"],
  "Office365 (OAuth 2.0)": ["smtp.office365.com", 587, "starttls"],
  "PA VietNam": ["mail.pavietnam.vn", 25, "ssl"],
  Yandex: ["smtp.yandex.com", 465, "ssl"],
  Khác: ["", 0, "none"],
} as const;
export const microsoft = "Office365 (OAuth 2.0)";
export class MailAccountDto {
  @IsOptional() @IsString() @MaxLength(80) id?: string;
  @IsIn(Object.keys(providers)) provider: keyof typeof providers;
  @IsString() @Matches(/^[^\r\n]+$/) @MaxLength(128) fromName: string;
  @IsEmail() fromEmail: string;
  @IsBoolean() system: boolean;
  @IsBoolean() basic: boolean;
  @IsBoolean() anonymous: boolean;
  @IsArray() @ArrayMaxSize(500) @IsString({ each: true }) @MaxLength(128, { each: true }) grants: string[];
  @IsString() @MaxLength(253) host: string;
  @IsInt() @Min(0) @Max(65535) port: number;
  @IsIn(["ssl", "starttls", "none"]) security: "ssl" | "starttls" | "none";
  @IsString() @MaxLength(254) @Matches(/^[^\r\n]*$/) username: string;
  @IsOptional() @IsString() @MaxLength(2048) password?: string;
}
export class SendMailDto {
  @IsString() @MaxLength(80) id: string;
  @IsArray() @ArrayNotEmpty() @ArrayMaxSize(50) @IsEmail({}, { each: true }) to: string[];
  @IsArray() @ArrayMaxSize(50) @IsEmail({}, { each: true }) cc: string[];
  @IsArray() @ArrayMaxSize(50) @IsEmail({}, { each: true }) bcc: string[];
  @IsString() @MaxLength(350) @Matches(/^[^\r\n]*$/) @Matches(/\S/, { message: "Tiêu đề chưa nhập" }) subject: string;
  @IsString() @MaxLength(50000) html: string;
}
export class MailTemplateDto {
  @IsOptional() @IsString() @MaxLength(5000) heading?: string;
  @IsOptional() @IsString() @MaxLength(5000) footer?: string;
  @IsString() @IsNotEmpty() @MaxLength(180) name: string;
  @IsString() @MaxLength(350) @Matches(/^[^\r\n]*$/) subject: string;
  @IsString() @MaxLength(120) @IsNotEmpty() object: string;
  @IsString() @MaxLength(120) topic: string;
  @IsString() @MaxLength(50000) html: string;
}
export class ConnectDto {
  @IsString() @MaxLength(80) id: string;
}
export class CallbackDto {
  @IsString() @MaxLength(200) state: string;
  @IsString() @MaxLength(8192) code: string;
}
