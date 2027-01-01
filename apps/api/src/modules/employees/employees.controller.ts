import { Body, Controller, Delete, ForbiddenException, Get, Header, Param, Patch, Post, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { IMAGE_MIME_TYPES } from "../../common/files/file-purposes";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { EMPLOYEE_EVENTS_PERMISSION, EmployeeEventsService } from "./employee-events.service";
import { employeeEditProfile } from "./employee-edit-profile";
import { EMPLOYEE_DIRECTORY_KEYS, EMPLOYEE_MANAGE_KEYS } from "./employee-permissions";
import { EmployeeListQueryDto } from "./employee-list-query";
import { AttachEmployeeDocumentDto, CreateEmployeeDto, LinkEmployeeAccountDto, UpdateEmployeeDto } from "./employees.dto";
import { ProfileChangeDto } from "./my-profile.dto";
import { MyProfileService } from "./my-profile.service";
import { EmployeesService } from "./employees.service";
import { PersonCardService } from "./person-card.service";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";

// Same keys as the route decorators: the data scope is the widest one among those the caller holds.
const DIRECTORY_KEYS = EMPLOYEE_DIRECTORY_KEYS;
const MANAGE_KEYS = EMPLOYEE_MANAGE_KEYS;

@ApiTags("employees")
@UseGuards(JwtAuthGuard, PermissionGuard)
@ApiBearerAuth()
@Controller("employees")
export class EmployeesController {
  constructor(
    private readonly employeesService: EmployeesService,
    private readonly dataScope: DataScopeService,
    private readonly salaryProfiles: SalaryProfilesService,
    private readonly myProfile: MyProfileService,
    private readonly employeeEvents: EmployeeEventsService,
    private readonly personCards: PersonCardService
  ) {}

  @Get()
  @RequireAnyPermission(...DIRECTORY_KEYS)
  @ApiOkResponse({ description: "Paginated employee profiles and tab counts within the caller's data scope." })
  async findAll(@CurrentUser() user: AuthenticatedUser, @Query() query: EmployeeListQueryDto) {
    const scope = await this.dataScope.resolve(user, DIRECTORY_KEYS);
    if (query.view === "legacy") return this.employeesService.findAll(scope);
    if (query.view === "managers") return this.employeesService.listManagerOptions(scope);
    // The account directory may cover more departments than the caller's HR grant.
    const account = user.account;
    const permissions = account?.effectivePermissionKeys ?? [];
    const profileScope = account?.adminRole === "system_admin" ? scope
      : !MANAGE_KEYS.some(key => permissions.includes(key)) ? null
      : permissions.includes("system.accounts.manage") ? await this.dataScope.resolve(user, MANAGE_KEYS)
      : scope;
    return this.employeesService.listPage(scope, query, profileScope);
  }

  @Post()
  @RequirePermissions(...MANAGE_KEYS)
  @ApiOkResponse({ description: "Create an employee profile and optionally provision a linked user account." })
  async create(@Body() body: CreateEmployeeDto, @CurrentUser() user: AuthenticatedUser) {
    const scope = await this.dataScope.resolve(user, MANAGE_KEYS);
    if (body.salaryProfiles?.length && !(await this.salaryProfiles.canManageDepartment(user, body.departmentId))) {
      throw new ForbiddenException("Cần quyền quản lý lương trong phạm vi để nhập lương khi tạo hồ sơ.");
    }
    return this.employeesService.create(body, user.account?.employeeId ?? undefined, scope, user);
  }

  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.myProfile.get(user);
  }

  @Patch("me")
  updateMyContact(@CurrentUser() user: AuthenticatedUser, @Body() dto: unknown) {
    return this.myProfile.contact(user, dto);
  }

  @Post("me/change-requests")
  requestMyProfileChange(@CurrentUser() user: AuthenticatedUser, @Body() dto: ProfileChangeDto) {
    return this.myProfile.request(user, dto);
  }

  @Patch(":id")
  @RequirePermissions(...MANAGE_KEYS)
  @ApiOkResponse({ description: "Update an employee profile within the caller's data scope." })
  async update(@Param("id") id: string, @Body() body: UpdateEmployeeDto, @CurrentUser() user: AuthenticatedUser) {
    const scope = await this.dataScope.resolve(user, MANAGE_KEYS);
    return this.employeesService.updateEmployee(id, body, user.account?.employeeId ?? undefined, scope, user);
  }

  @Patch(":id/account")
  @RequirePermissions(...MANAGE_KEYS)
  @ApiOkResponse({ description: "Link or unlink an employee profile with a user account." })
  async updateAccount(@Param("id") id: string, @Body() body: LinkEmployeeAccountDto, @CurrentUser() user: AuthenticatedUser) {
    const scope = await this.dataScope.resolve(user, MANAGE_KEYS);
    return this.employeesService.updateEmployeeAccount(id, body, user.account?.employeeId ?? undefined, scope);
  }

  @Get("org-chart")
  @RequirePermissions("employees.department.manage")
  @ApiOkResponse({ description: "Department tree with department heads and members." })
  getOrgChart() {
    return this.employeesService.getOrgChart();
  }

  @Get(":id/documents/:documentId")
  async getDocument(
    @Param("id") id: string,
    @Param("documentId") documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Query("inline") inline: string | undefined,
    @Res() response: Response
  ) {
    const account = user.account;
    const own = account?.employeeId === id;
    if (!own && account?.adminRole !== "system_admin" && !DIRECTORY_KEYS.some((key) => account?.effectivePermissionKeys.includes(key))) {
      throw new ForbiddenException("Bạn không có quyền xem tài liệu hồ sơ này.");
    }
    const scope = own
      ? { level: "self" as const, employeeIds: [id], departmentIds: [] }
      : await this.dataScope.resolve(user, DIRECTORY_KEYS);
    const document = await this.employeesService.getDocument(id, documentId, scope);
    const safeImages: readonly string[] = IMAGE_MIME_TYPES;
    const disposition = inline === "1" && safeImages.includes(document.mimeType) ? "inline" : "attachment";
    response.setHeader("Cache-Control", "private, no-store");

    if (document.file) {
      response.redirect(302, await this.employeesService.downloadUrl(document.file, disposition));
      return;
    }

    // Legacy documents stored their bytes in Postgres before object storage (HR-07).
    response.setHeader("Content-Type", document.mimeType);
    response.setHeader("Content-Length", document.size.toString());
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Disposition", `${disposition}; filename*=UTF-8''${encodeURIComponent(document.fileName)}`);
    response.send(document.content);
  }

  @Post(":id/documents")
  @RequirePermissions(...MANAGE_KEYS)
  @ApiOkResponse({ description: "Attach a file uploaded through /files (purpose employee_document) to the profile." })
  async attachDocument(@Param("id") id: string, @Body() body: AttachEmployeeDocumentDto, @CurrentUser() user: AuthenticatedUser) {
    const scope = await this.dataScope.resolve(user, MANAGE_KEYS);
    return this.employeesService.attachDocument(id, body, user.account?.employeeId ?? undefined, scope);
  }

  @Delete(":id/documents/:documentId")
  @RequirePermissions(...MANAGE_KEYS)
  @ApiOkResponse({ description: "Remove a profile document and its stored file." })
  async removeDocument(@Param("id") id: string, @Param("documentId") documentId: string, @CurrentUser() user: AuthenticatedUser) {
    const scope = await this.dataScope.resolve(user, MANAGE_KEYS);
    return this.employeesService.removeDocument(id, documentId, user.account?.employeeId ?? undefined, scope);
  }

  @Get("upcoming-events")
  @Header("Cache-Control", "private, no-store")
  @RequirePermissions(EMPLOYEE_EVENTS_PERMISSION)
  @ApiOkResponse({ description: "Birthdays and work anniversaries in scope, from today through the next 29 days in Vietnam time." })
  upcomingEvents(@CurrentUser() user: AuthenticatedUser) {
    return this.employeeEvents.upcoming(user);
  }

  @Get("cards/:accountId")
  @Header("Cache-Control", "private, no-store")
  @RequireAnyPermission(...DIRECTORY_KEYS)
  @ApiOkResponse({ description: "Short card of an account holder; email and profile link only within the caller's scope." })
  personCard(@Param("accountId") accountId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.personCards.get(user, accountId);
  }

  @Get(":id/edit")
  @Header("Cache-Control", "private, no-store")
  @RequirePermissions(...MANAGE_KEYS)
  @ApiOkResponse({ description: "Editable employee fields in the caller's HR management scope." })
  async findForEdit(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    const scope = await this.dataScope.resolve(user, MANAGE_KEYS);
    const employee = await this.employeesService.findOneInScope(id, scope);
    return employeeEditProfile(employee);
  }

  @Get(":id")
  @RequireAnyPermission(...DIRECTORY_KEYS)
  @ApiOkResponse({ description: "Single employee profile; 404 outside the caller's data scope." })
  async findOne(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.employeesService.findOneInScope(id, await this.dataScope.resolve(user, DIRECTORY_KEYS));
  }
}
