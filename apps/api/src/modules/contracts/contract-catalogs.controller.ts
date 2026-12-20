import {
  Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, StreamableFile, UploadedFile, UseGuards, UseInterceptors
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { XLSX_MIME_TYPE } from "../../common/import-export/spreadsheet";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import {
  CatalogCreate, CatalogDelete, CatalogExport, CatalogImport, CatalogItemRoute, CatalogRoute, CatalogSelection, CatalogUpdate
} from "./contract-catalogs.dto";
import { ContractCatalogsService } from "./contract-catalogs.service";
import { catalogFileName, maxCatalogBytes } from "./contract-catalog-workbook";

@ApiTags("contracts")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.salary.manage")
@Controller("contract-catalogs")
export class ContractCatalogsController {
  constructor(private readonly catalog: ContractCatalogsService) {}

  @Get(":kind")
  @Header("Cache-Control", "private, no-store")
  list(@CurrentUser() user: AuthenticatedUser, @Param() route: CatalogRoute) {
    return this.catalog.list(user, route.kind);
  }

  @Post(":kind")
  @Header("Cache-Control", "private, no-store")
  create(@CurrentUser() user: AuthenticatedUser, @Param() route: CatalogRoute, @Body() input: CatalogCreate) {
    return this.catalog.create(user, route.kind, input.items);
  }

  @Patch(":kind/:id")
  @Header("Cache-Control", "private, no-store")
  update(@CurrentUser() user: AuthenticatedUser, @Param() route: CatalogItemRoute, @Body() input: CatalogUpdate) {
    return this.catalog.update(user, route.kind, route.id, input);
  }

  @Delete(":kind/:id")
  async remove(@CurrentUser() user: AuthenticatedUser, @Param() route: CatalogItemRoute, @Body() input: CatalogDelete) {
    await this.catalog.remove(user, route.kind, [{ id: route.id, updatedAt: input.updatedAt }]);
    return { id: route.id };
  }

  @Post(":kind/delete")
  @HttpCode(200)
  removeSelected(@CurrentUser() user: AuthenticatedUser, @Param() route: CatalogRoute, @Body() input: CatalogSelection) {
    return this.catalog.remove(user, route.kind, input.items);
  }

  @Post(":kind/export")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  async export(@CurrentUser() user: AuthenticatedUser, @Param() route: CatalogRoute, @Body() input: CatalogExport) {
    const body = await this.catalog.exportWorkbook(user, route.kind, input.ids);
    return new StreamableFile(body, {
      type: XLSX_MIME_TYPE, length: body.length, disposition: 'attachment; filename="' + catalogFileName(route.kind) + '"'
    });
  }

  @Post(":kind/import")
  @HttpCode(200)
  @Header("Cache-Control", "private, no-store")
  @UseInterceptors(FileInterceptor("file", { limits: { files: 1, fields: 3, fileSize: maxCatalogBytes } }))
  import(@CurrentUser() user: AuthenticatedUser, @Param() route: CatalogRoute,
    @Body() input: CatalogImport, @UploadedFile() file?: Express.Multer.File) {
    return this.catalog.importWorkbook(user, route.kind, input, file);
  }

  @Get(":kind/import-history")
  @Header("Cache-Control", "private, no-store")
  history(@CurrentUser() user: AuthenticatedUser, @Param() route: CatalogRoute) {
    return this.catalog.history(user, route.kind);
  }

  @Get(":kind/import-history/:id")
  @Header("Cache-Control", "private, no-store")
  detail(@CurrentUser() user: AuthenticatedUser, @Param() route: CatalogItemRoute) {
    return this.catalog.detail(user, route.kind, route.id);
  }
}
