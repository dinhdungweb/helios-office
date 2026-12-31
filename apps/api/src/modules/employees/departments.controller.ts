import { ForbiddenException, Body, Controller, DefaultValuePipe, Delete, Get, Param, ParseIntPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { DepartmentImportDto } from "./department-import.dto";
import { DeleteDepartmentCatalogsDto, DepartmentCatalogDto, DepartmentCatalogHistoryDto, UpdateDepartmentCatalogDto } from "./department-catalog.dto";
import { DepartmentCatalogService } from "./department-catalog.service";
import { DepartmentToolsService } from "./department-tools.service";
import { DepartmentStructureService } from "./department-structure.service";
import { CreateDepartmentDto, MoveDepartmentDto, RestoreDepartmentDto, UpdateDepartmentDto } from "./employees.dto";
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
  constructor(private readonly employeesService: EmployeesService, private readonly tools: DepartmentToolsService, private readonly catalogs: DepartmentCatalogService, private readonly structure: DepartmentStructureService) {}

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

  @Get("catalogs")
  @ApiOkResponse({ description: "Khối nghiệp vụ and Loại phòng ban, newest first, with the departments that use them." })
  findCatalogs() {
    return this.catalogs.list();
  }

  @Post("catalogs")
  @ApiOkResponse({ description: "Create a business unit or a department type." })
  createCatalog(@Body() body: DepartmentCatalogDto, @CurrentUser() user: AuthenticatedUser) {
    return this.catalogs.create(user, body);
  }

  @Post("catalogs/delete")
  @ApiOkResponse({ description: "Delete catalog rows; departments that use them keep an empty value." })
  removeCatalogs(@Body() body: DeleteDepartmentCatalogsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.catalogs.remove(user, body.ids);
  }

  @Patch("catalogs/:id")
  @ApiOkResponse({ description: "Rename, stop or reactivate a catalog row." })
  updateCatalog(@Param("id") id: string, @Body() body: UpdateDepartmentCatalogDto, @CurrentUser() user: AuthenticatedUser) {
    return this.catalogs.update(user, id, body);
  }

  @Get("catalogs/:id/history")
  @ApiOkResponse({ description: "Activity of one catalog row, newest first, by day and action." })
  catalogHistory(@Param("id") id: string, @Query() query: DepartmentCatalogHistoryDto) {
    return this.catalogs.history(id, query);
  }

  @Post("sync-employees")
  @ApiOkResponse({ description: "Queue a refresh of the profile fields taken from each employee's department." })
  syncEmployees(@CurrentUser() user: AuthenticatedUser) {
    return this.catalogs.syncEmployees(user);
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

  @Post(":id/move")
  @ApiOkResponse({ description: "Swap a department with the one above or below it under the same parent." })
  move(@Param("id") id: string, @Body() body: MoveDepartmentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.structure.move(user, id, body.direction);
  }

  @Post(":id/archive")
  @ApiOkResponse({ description: "Close a department without employees; the departments below move up one level." })
  archive(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.structure.archive(user, id);
  }

  @Post(":id/restore")
  @ApiOkResponse({ description: "Reopen a closed department, optionally with another code or parent." })
  restore(@Param("id") id: string, @Body() body: RestoreDepartmentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.structure.restore(user, id, body ?? {});
  }

  @Delete(":id")
  @ApiOkResponse({ description: "Permanently delete a department without employees; the departments below move up one level." })
  remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.structure.remove(user, id);
  }
}
