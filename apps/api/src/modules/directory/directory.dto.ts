import { ApiPropertyOptional, PickType } from "@nestjs/swagger";
import { IsIn, IsOptional, Max, MaxLength } from "class-validator";
import { ListQueryDto } from "../../common/pagination/list-query";

export class DirectoryQueryDto extends PickType(ListQueryDto, ["page", "limit", "q"]) {
  @Max(1_000_000)
  declare page?: number;

  @MaxLength(100)
  declare q?: string;

  @ApiPropertyOptional({
    enum: ["participants", "delegation"],
    description: "Return the compact picker response for requests or delegations. Omit for the paginated directory."
  })
  @IsOptional()
  @IsIn(["participants", "delegation"])
  purpose?: "participants" | "delegation";
}
