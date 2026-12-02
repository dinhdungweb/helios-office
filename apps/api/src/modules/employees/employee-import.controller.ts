import { Body, Controller, Post } from "@nestjs/common";
import { ApiBearerAuth, ApiProperty, ApiTags } from "@nestjs/swagger";
import { IsUUID } from "class-validator";
import { ImportsService } from "../../common/import-export/imports.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { EMPLOYEE_IMPORT_TYPE } from "./employee-import.handler";

class CreateEmployeeImportDto {
  @ApiProperty({ description: "ID of a completed import_file upload owned by the caller." })
  @IsUUID()
  fileId!: string;
}

// The global JwtAuthGuard authenticates the caller. ImportsService checks the
// handler's employee management permission and verifies ownership of the upload.
@ApiTags("employees")
@ApiBearerAuth()
@Controller("employees")
export class EmployeeImportController {
  constructor(private readonly imports: ImportsService) {}

  @Post("import")
  createEmployeeImport(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateEmployeeImportDto) {
    return this.imports.create(user, { type: EMPLOYEE_IMPORT_TYPE, fileId: body.fileId });
  }
}
