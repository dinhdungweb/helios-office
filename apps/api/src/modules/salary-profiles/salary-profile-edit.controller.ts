import { Body, Controller, Param, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { EditSalaryProfilesDto } from "./salary-profile-edit.dto";
import { SalaryProfileEditService } from "./salary-profile-edit.service";

@ApiTags("salary")
@UseGuards(JwtAuthGuard, PermissionGuard)
@ApiBearerAuth()
@Controller("employees/:id/salary-profiles")
export class SalaryProfileEditController {
  constructor(private readonly editor: SalaryProfileEditService) {}

  @Patch()
  @RequirePermissions("employees.department.manage", "permission.salary.manage")
  @ApiOkResponse({ description: "Apply manual salary edits to one employee with a version check." })
  edit(@Param("id") id: string, @Body() body: EditSalaryProfilesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.editor.edit(user, id, body);
  }
}
