import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsUUID, IsInt, ValidateNested, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, ValidateIf } from "class-validator";

export class RemoveMachineImportsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ArrayUnique() @IsUUID("4", { each: true })
  ids!: string[];
}

export class AttendanceDeviceConnectorDto {
  @IsOptional() @IsString() @MaxLength(255) clientId?: string;
  @IsOptional() @IsString() @MaxLength(2000) clientSecret?: string;
  @IsOptional() @IsString() @MaxLength(4000) token?: string;
  @IsOptional() @IsString() @MaxLength(1000) apiUrl?: string;
  @IsOptional() @IsString() @MaxLength(255) domain?: string;
  @IsOptional() @IsString() @MaxLength(2000) appKey?: string;
  @IsOptional() @IsString() @MaxLength(2000) secretKey?: string;
  @IsOptional() @IsString() @MaxLength(255) username?: string;
  @IsOptional() @IsString() @MaxLength(2000) password?: string;
}
export class CreateAttendanceDeviceDto {
  @IsOptional() @ValidateNested() @Type(() => AttendanceDeviceConnectorDto) connector?: AttendanceDeviceConnectorDto;
  @IsOptional() @IsInt() @IsIn([10, 15, 20]) scanInterval?: number;
  @IsOptional() @IsInt() @IsIn([20, 40, 60, 80, 100, 300, 400, 500]) scanPageSize?: number;
  @ApiProperty({ example: "VP-01", description: "The id the device sends as device_id when syncing" })
  @IsString()
  @IsNotEmpty({ message: "Nhập mã máy." })
  @MaxLength(100)
  @Matches(/^[A-Za-z0-9._:+-]+$/, { message: "Mã máy chỉ gồm chữ không dấu, số, dấu chấm, hai chấm, dấu cộng, gạch ngang, gạch dưới." })
  deviceId!: string;

  @ApiPropertyOptional({ example: "Máy văn phòng tầng 3" })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(120)
  deviceName?: string | null;

  @ApiPropertyOptional({ example: "NGT" })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(32)
  storeCode?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  workplaceId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(500)
  note?: string | null;


  @IsOptional() @IsString() @MaxLength(40)
  machineType?: string | null;

  @IsOptional() @IsString() @MaxLength(160)
  locationName?: string | null;

  @IsOptional() @IsString() @MaxLength(255)
  ipAddress?: string | null;

  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  syncFromDate?: string | null;

  @IsOptional() @IsIn(["both", "in", "out"])
  allowedPunches?: "both" | "in" | "out";

  @ApiPropertyOptional({ enum: ["active", "inactive"] })
  @IsOptional()
  @IsIn(["active", "inactive"])
  status?: "active" | "inactive";
}

// The device id is fixed once created: the machine sends it with every sync.
export class UpdateAttendanceDeviceDto extends PartialType(CreateAttendanceDeviceDto) {}

export class ReprocessAttendanceDeviceDto {
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
}
