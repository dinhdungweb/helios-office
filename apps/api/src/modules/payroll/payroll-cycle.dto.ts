import { IsInt, IsString, IsUUID, Matches, Max, Min } from "class-validator";

export class CreatePayrollCycleDto {
  @IsUUID() templateId!: string;

  @IsInt() @Min(1) @Max(2147483647) templateVersion!: number;

  @IsString()
  @Matches(/^(?:20\d{2}|2100)-(?:0[1-9]|1[0-2])$/, { message: "Chọn tháng hợp lệ, từ năm 2000 đến 2100." })
  month!: string;
}
