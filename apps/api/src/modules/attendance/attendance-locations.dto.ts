import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min
} from "class-validator";

// POST / PATCH /attendance-locations (DV-07). PATCH takes the whole place, like the form sends it.
export class LocationBatchDto {
  @IsIn(["gps", "wifi"])
  kind!: "gps" | "wifi";

  @IsString()
  @IsNotEmpty()
  @MaxLength(180)
  fileName!: string;

  @IsInt()
  @Min(1)
  @Max(1048576)
  firstRow!: number;

  @IsArray()
  @ArrayMaxSize(500)
  rows!: unknown[];
}

export class AttendanceLocationDto {
  @ApiProperty({ example: "Văn phòng Hà Nội" })
  @IsString()
  @IsNotEmpty({ message: "Nhập tên điểm chấm công." })
  @MaxLength(120, { message: "Tên địa điểm tối đa 120 ký tự." })
  name!: string;

  // "Mã địa điểm" names the place in attendance formulas (GPS_<mã>). Left out = keep or assign one.
  @ApiPropertyOptional({ example: "VPHN" })
  @IsOptional()
  @IsString()
  @MaxLength(30, { message: "Mã địa điểm tối đa 30 ký tự." })
  code?: string | null;

  @ApiProperty({ enum: ["gps", "wifi", "ip"] })
  @IsIn(["gps", "wifi", "ip"], { message: "Loại địa điểm không hợp lệ." })
  type!: "gps" | "wifi" | "ip";

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  workplaceId?: string | null;

  @ApiPropertyOptional({ example: 21.0285 })
  @IsOptional()
  @IsNumber({}, { message: "Vĩ độ phải là số." })
  @Min(-90, { message: "Vĩ độ phải từ -90 đến 90." })
  @Max(90, { message: "Vĩ độ phải từ -90 đến 90." })
  latitude?: number | null;

  @ApiPropertyOptional({ example: 105.8542 })
  @IsOptional()
  @IsNumber({}, { message: "Kinh độ phải là số." })
  @Min(-180, { message: "Kinh độ phải từ -180 đến 180." })
  @Max(180, { message: "Kinh độ phải từ -180 đến 180." })
  longitude?: number | null;

  @ApiPropertyOptional({ example: 100 })
  @IsOptional()
  @IsInt({ message: "Bán kính phải là số nguyên." })
  @Min(10, { message: "Bán kính cho phép từ 10 đến 5.000 m." })
  @Max(5000, { message: "Bán kính cho phép từ 10 đến 5.000 m." })
  radiusMeters?: number;

  @ApiPropertyOptional({ example: "Helios-Office" })
  @IsOptional()
  @IsString()
  @MaxLength(64, { message: "Tên Wifi tối đa 64 ký tự." })
  ssid?: string | null;

  @ApiPropertyOptional({ example: "a4:2b:b0:12:34:56" })
  @IsOptional()
  @IsString()
  @MaxLength(32, { message: "Địa chỉ BSSID tối đa 32 ký tự." })
  bssid?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100, { message: "Nhập tối đa 100 địa chỉ BSSID." })
  @IsString({ each: true })
  @MaxLength(32, { each: true, message: "Địa chỉ BSSID tối đa 32 ký tự." })
  bssids?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  departmentIds?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  @MaxLength(100, { each: true })
  employeeIds?: string[];

  @ApiPropertyOptional({ type: [String], example: ["113.160.12.0/24"] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50, { message: "Nhập tối đa 50 địa chỉ hoặc dải IP." })
  @IsString({ each: true })
  ipRanges?: string[];

  @ApiPropertyOptional({ example: "cuahang.example.com", nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(254, { message: "Tên miền DDNS quá dài." })
  ddnsHost?: string | null;

  @ApiPropertyOptional({ enum: ["active", "inactive"] })
  @IsOptional()
  @IsIn(["active", "inactive"])
  status?: "active" | "inactive";

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: "Ghi chú tối đa 500 ký tự." })
  note?: string | null;
}
