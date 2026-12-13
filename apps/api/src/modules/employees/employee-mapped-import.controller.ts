import { Controller, Get } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import { EmployeeMappedImportHandler } from "./employee-mapped-import.handler";

@ApiTags("employees")
@ApiBearerAuth()
@Controller("employees/import")
export class EmployeeMappedImportController {
  constructor(private readonly handler: EmployeeMappedImportHandler, private readonly registry: ImportExportRegistry) {}
  @Get("options")
  async options(@CurrentUser() user: AuthenticatedUser) {
    this.registry.assertAllowed(user, this.handler);
    return { type: this.handler.type, fields: await this.handler.mappingFieldsFor(user), canAutoCreate: await this.handler.canAutoCreate(user) };
  }
}
