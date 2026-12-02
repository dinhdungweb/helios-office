import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { CreateSalaryComponentDto, UpdateSalaryComponentDto } from "./salary-profiles.dto";
import { SalaryProfilesService } from "./salary-profiles.service";

// PY-05 (minimal, Phase 4): salary and allowance items. Read by whoever builds profiles; changed by HR
// holding permission.salary.manage.
@ApiTags("salary")
@UseGuards(JwtAuthGuard, PermissionGuard)
@ApiBearerAuth()
@Controller("salary-components")
export class SalaryComponentsController {
  constructor(private readonly salary: SalaryProfilesService) {}

  @Get()
  @RequireAnyPermission("employees.department.manage", "system.accounts.manage", "permission.salary.view", "permission.salary.manage")
  @ApiOkResponse({ description: "Salary and allowance items." })
  list(@Query("includeArchived") includeArchived?: string) {
    return this.salary.listComponents(includeArchived === "true");
  }

  @Post()
  @RequireAnyPermission("permission.salary.manage")
  @ApiOkResponse({ description: "Create a salary or allowance item." })
  create(@Body() body: CreateSalaryComponentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.salary.createComponent(body, user);
  }

  @Patch(":id")
  @RequireAnyPermission("permission.salary.manage")
  @ApiOkResponse({ description: "Edit or archive a salary or allowance item." })
  update(@Param("id") id: string, @Body() body: UpdateSalaryComponentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.salary.updateComponent(id, body, user);
  }

  @Delete(":id")
  @RequireAnyPermission("permission.salary.manage")
  @ApiOkResponse({ description: "Delete an item no salary profile uses." })
  remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.salary.deleteComponent(id, user);
  }
}
