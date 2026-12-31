import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from "class-validator";

export class AccountImportRowDto {
  @ApiProperty({ example: "linhmn", description: "Tên đăng nhập" })
  @IsString()
  @MaxLength(200)
  username!: string;

  @ApiProperty({ example: "NV001", description: "Email hoặc mã nhân sự" })
  @IsString()
  @MaxLength(320)
  employee!: string;
}

export class ImportAccountsDto {
  @ApiPropertyOptional({ description: "Import returned by the first part of the file; omit it to start a new import." })
  @IsOptional()
  @IsUUID()
  job?: string;

  @ApiProperty({ example: "grp-employees" })
  @IsString()
  @MinLength(1)
  permissionGroupId!: string;

  @ApiProperty()
  @IsBoolean()
  randomPassword!: boolean;

  @ApiProperty()
  @IsBoolean()
  sendInviteEmail!: boolean;

  @ApiPropertyOptional({ description: "First password for everyone in the file, when randomPassword is off." })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  password?: string;

  // Every account takes several identity-provider calls, so the web sends a long file in parts.
  @ApiProperty({ type: [AccountImportRowDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => AccountImportRowDto)
  rows!: AccountImportRowDto[];
}
