import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, Max, Min, ValidateNested } from "class-validator";
import { CreateHolidayDto } from "./holidays.dto";

class HolidayRow extends CreateHolidayDto {
  @IsOptional() @IsInt() @Min(2000) @Max(2100) repeatUntil?: number;
}
export class HolidayBatchDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => HolidayRow)
  rows!: HolidayRow[];
}
