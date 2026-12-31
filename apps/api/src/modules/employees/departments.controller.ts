import { ForbiddenException, Body, Controller, DefaultValuePipe, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { DepartmentImportDto } from "./department-import.dto";
import { DepartmentToolsService } from "./department-tools.service";
import { CreateDepartmentDto, UpdateDepartmentDto } from "./employees.dto";
import { EmployeesService } from "./employees.service";

function checkSupervisorGroups(body: CreateDepartmentDto | UpdateDepartmentDto, user: AuthenticatedUser) {
  if (body.supervisorIds?.some(id => id.startsWith("@permission:")) &&
      user.account?.adminRole !== "system_admin" &&
      !user.account?.effectivePermissionKeys.includes("system.accounts.manage")) {
    throw new ForbiddenException("Không có quyền gán nhóm người dùng.");
  }
}

@ApiTags("departments")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission("employees.department.manage", "system.accounts.manage")
@ApiBearerAuth()
@Controller("departments")
export class DepartmentsController {
  constructor(private readonly employeesService: EmployeesService, private readonly tools: DepartmentToolsService) {}

  @Get()
  @ApiOkResponse({ description: "Company departments and headcount." })
  findAll(@Query("includeArchived") includeArchived?: string) {
    return this.employeesService.findDepartments(includeArchived === "true");
  }

  @Get("history")
  @ApiOkResponse({ description: "Creations, edits, closings and deletions of departments, newest first." })
  history(@Query("page", new DefaultValuePipe(1), ParseIntPipe) page: number) {
    return this.tools.history(Math.min(Math.max(page, 1), 10_000));
  }

  @Get("import-history")
  @ApiOkResponse({ description: "Excel imports of departments, or the rows of one with ?job=." })
  importHistory(@Query("job") job?: string) {
    return this.tools.importHistory(job || undefined);
  }

  @Post("import")
  @ApiOkResponse({ description: "Create departments from the mapped columns of an Excel file." })
  importDepartments(@Body() body: DepartmentImportDto, @CurrentUser() user: AuthenticatedUser) {
    return this.tools.importDepartments(user, body);
  }

  @Post()
  @ApiOkResponse({ description: "Create a department." })
  create(@Body() body: CreateDepartmentDto, @CurrentUser() user: AuthenticatedUser) {
    checkSupervisorGroups(body, user);
    return this.employeesService.createDepartment(body, user.account?.employeeId ?? undefined);
  }

  @Patch(":id")
  @ApiOkResponse({ description: "Update department name, parent, or head." })
  update(@Param("id") id: string, @Body() body: UpdateDepartmentDto, @CurrentUser() user: AuthenticatedUser) {
    checkSupervisorGroups(body, user);
    return this.employeesService.updateDepartment(id, body, user.account?.employeeId ?? undefined);
  }

  @Post(":id/archive")
  @ApiOkResponse({ description: "Archive an empty department without deleting history." })
  archive(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.employeesService.archiveDepartment(id, user.account?.employeeId ?? undefined);
  }

  @Post(":id/restore")
  @ApiOkResponse({ description: "Restore an archived department." })
  restore(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.employeesService.restoreDepartment(id, user.account?.employeeId ?? undefined);
  }

  @Delete(":id")
  @ApiOkResponse({ description: "Permanently delete an archived empty department." })
  remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.employeesService.deleteDepartment(id, user.account?.employeeId ?? undefined);
  }
}
