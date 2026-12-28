import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CatalogImportDto, CatalogHistoryDto } from "./certificate-types.controller";
import { ReceiptCatalogService } from "./receipt-catalog.service";

class Version {
  @IsInt() @Min(1) version!: number;
}
class ReceiptRow {
  @IsString() @MinLength(1) @MaxLength(200) name!: string;
  @IsBoolean() attachment!: boolean;
}
class NewReceipts {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ReceiptRow)
  items!: ReceiptRow[];
}
class EditReceipt extends Version {
  @ValidateIf((_, v) => v !== undefined) @IsString() @MinLength(1) @MaxLength(200) name?: string;
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() attachment?: boolean;
  @ValidateIf((_, v) => v !== undefined) @IsBoolean() active?: boolean;
}
class DeleteReceipt extends Version {
  @IsString() @MinLength(1) @MaxLength(128) id!: string;
}
class DeleteReceipts {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => DeleteReceipt)
  items!: DeleteReceipt[];
}
class EditPolicy extends Version {
  @IsBoolean() autoComplete!: boolean;
}

@Controller("employee-receipts")
@UseGuards(JwtAuthGuard)
export class ReceiptCatalogController {
  constructor(private readonly types: ReceiptCatalogService) {}
  @Get() list(@CurrentUser() user: AuthenticatedUser, @Query("includeInactive") inactive?: string) {
    return this.types.list(user, inactive === "true");
  }
  @Patch("policy") policy(@CurrentUser() user: AuthenticatedUser, @Body() dto: EditPolicy) {
    return this.types.policy(user, dto);
  }
  @Get("import-history") importHistory(@CurrentUser() user: AuthenticatedUser, @Query("job") job?: string) {
    return this.types.importHistory(user, job || undefined);
  }
  @Post("delete-selected") removeMany(@CurrentUser() user: AuthenticatedUser, @Body() dto: DeleteReceipts) {
    return this.types.removeMany(user, dto.items);
  }
  @Post("import") importTypes(@CurrentUser() user: AuthenticatedUser, @Body() dto: CatalogImportDto) {
    return this.types.importTypes(user, dto);
  }
  @Get(":id/history") history(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") id: string,
    @Query() query: CatalogHistoryDto,
  ) {
    return this.types.history(user, id, query);
  }
  @Post() create(@CurrentUser() user: AuthenticatedUser, @Body() dto: NewReceipts) {
    return this.types.createMany(user, dto.items);
  }
  @Patch(":id") update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: EditReceipt) {
    return this.types.update(user, id, dto);
  }
  @Delete(":id") remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: Version) {
    return this.types.remove(user, id, dto.version);
  }
}
