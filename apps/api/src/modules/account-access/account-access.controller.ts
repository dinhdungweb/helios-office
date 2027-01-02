import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import {
  CreatePermissionDefinitionDto,
  CreatePermissionGroupDto,
  CreateUserAccountDto,
  UpdatePermissionDefinitionDto,
  UpdatePermissionGroupDto,
  UpdatePermissionOverridesDto,
  UpdateUserAccountDto
} from "./account-access.dto";
import { AccountAccessService } from "./account-access.service";
import { ImportAccountsDto } from "./account-import.dto";
import { AccountImportService } from "./account-import.service";
import { ResetAccountPasswordDto } from "./account-password.dto";
import { AccountPasswordService } from "./account-password.service";
import { AccountActivityService } from "./account-activity.service";
import { AccountActivityQueryDto, LoginHistoryQueryDto } from "./login-activity.dto";
import { PermissionGroupHistoryQueryDto, PermissionGroupsService } from "./permission-groups.service";
import { LoginActivityService } from "./login-activity.service";
import { TwoFactorService } from "../two-factor/two-factor.service";

@ApiTags("account-access")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("system.accounts.manage")
@ApiBearerAuth()
@Controller("account-access")
export class AccountAccessController {
  constructor(
    private readonly accountAccessService: AccountAccessService,
    private readonly dataScope: DataScopeService,
    private readonly passwords: AccountPasswordService,
    private readonly loginActivity: LoginActivityService,
    private readonly twoFactor: TwoFactorService,
    private readonly activity: AccountActivityService,
    private readonly imports: AccountImportService,
    private readonly groups: PermissionGroupsService
  ) {}

  @Get("summary")
  @ApiOkResponse({ description: "Account role, lifecycle status, and custom permission summary." })
  getSummary() {
    return this.accountAccessService.findSummary();
  }

  @Get("unprovisioned-employees")
  @ApiOkResponse({ description: "Employee profiles without an account, for the inactive user tab." })
  findUnprovisionedEmployees() {
    return this.accountAccessService.findUnprovisionedEmployees();
  }

  @Get("accounts")
  @ApiOkResponse({ description: "User accounts with role, group, status, and effective permissions." })
  findAccounts() {
    return this.accountAccessService.findAccounts();
  }

  @Post("accounts")
  @ApiOkResponse({ description: "Create a user account and optionally bind it to an employee." })
  createAccount(@Body() body: CreateUserAccountDto, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.createAccount(body, user.account?.employeeId ?? undefined);
  }

  @Post("accounts/import")
  @HttpCode(200)
  @ApiOkResponse({ description: "Activate up to 20 employees with chosen usernames; pass the returned job to add the next rows of the same file." })
  importAccounts(@Body() body: ImportAccountsDto, @CurrentUser() user: AuthenticatedUser) {
    return this.imports.importRows(user, body);
  }

  @Get("accounts/import/:job")
  @ApiOkResponse({ description: "Result of the caller's own import, row by row." })
  findAccountImport(@Param("job", ParseUUIDPipe) job: string, @CurrentUser() user: AuthenticatedUser) {
    return this.imports.findImport(user, job);
  }

  @Get("accounts/:id")
  @ApiOkResponse({ description: "Single user account with resolved group and effective permissions." })
  findOne(@Param("id") id: string) {
    return this.accountAccessService.findOne(id);
  }

  @Get("accounts/:id/activity")
  @ApiOkResponse({ description: "What was done to this account, newest first, 10 at a time." })
  findActivity(@Param("id") id: string, @Query() query: AccountActivityQueryDto) {
    return this.activity.list(id, query.before);
  }

  @Get("accounts/:id/activity/:auditId/permissions")
  @ApiOkResponse({ description: "Permissions the account held right after one activity entry." })
  findActivityPermissions(@Param("id") id: string, @Param("auditId") auditId: string) {
    return this.activity.permissionsAt(id, auditId);
  }

  @Get("accounts/:id/effective-permissions")
  @ApiOkResponse({ description: "Every permission the account holds with its data scope and source (group/custom)." })
  async findEffectivePermissions(@Param("id") id: string) {
    await this.accountAccessService.findOne(id); // 404 for unknown accounts
    return { accountId: id, grants: await this.dataScope.grantsFor(id) };
  }

  @Get("accounts/:id/permission-overrides")
  @ApiOkResponse({ description: "Permissions granted or revoked for this account on top of its group, with the effective result." })
  async findPermissionOverrides(@Param("id") id: string) {
    const overrides = await this.accountAccessService.findPermissionOverrides(id);
    return { ...overrides, grants: await this.dataScope.grantsFor(id) };
  }

  @Put("accounts/:id/permission-overrides")
  @ApiOkResponse({ description: "Replace the account's permission overrides (grant with optional scope, or revoke)." })
  async updatePermissionOverrides(@Param("id") id: string, @Body() body: UpdatePermissionOverridesDto, @CurrentUser() user: AuthenticatedUser) {
    const overrides = await this.accountAccessService.updatePermissionOverrides(id, body, user.account?.employeeId ?? undefined);
    return { ...overrides, grants: await this.dataScope.grantsFor(id) };
  }

  @Patch("accounts/:id")
  @ApiOkResponse({ description: "Update user account role, group, status, and custom permissions." })
  updateAccount(@Param("id") id: string, @Body() body: UpdateUserAccountDto, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.updateAccount(id, body, user.account?.employeeId ?? undefined);
  }

  @Post("accounts/:id/activate")
  @ApiOkResponse({ description: "Activate a pending user account." })
  activateAccount(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.activateAccount(id, user.account?.employeeId ?? undefined);
  }

  @Post("accounts/:id/close")
  @ApiOkResponse({ description: "Close a user account so it can no longer sign in." })
  closeAccount(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.closeAccount(id, user.account?.employeeId ?? undefined);
  }

  @Post("accounts/:id/resend-invite")
  @ApiOkResponse({ description: "Send a reset-password invite email for an active account." })
  resendInvite(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.resendInvite(id, user.account?.employeeId ?? undefined);
  }

  @Post("accounts/:id/reset-password")
  @HttpCode(200)
  @ApiOkResponse({ description: "Email a reset link or set a temporary password; optionally end the account's sessions." })
  resetPassword(@Param("id") id: string, @Body() body: ResetAccountPasswordDto, @CurrentUser() user: AuthenticatedUser) {
    return this.passwords.resetAccountPassword(id, body, user);
  }

  @Post("accounts/:id/force-logout")
  @HttpCode(200)
  @ApiOkResponse({ description: "End every session of the account; its existing access tokens stop working at once." })
  forceLogout(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.loginActivity.forceLogout(id, user);
  }

  @Post("accounts/:id/two-factor/reset")
  @HttpCode(200)
  @ApiOkResponse({ description: "Remove the account's authenticator app and verified sessions (lost phone)." })
  resetTwoFactor(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.twoFactor.resetForAccount(id, user);
  }

  @Get("accounts/:id/login-history")
  @ApiOkResponse({ description: "Recent sign-in attempts of the account, newest first." })
  findLoginHistory(@Param("id") id: string, @Query() query: LoginHistoryQueryDto) {
    return this.loginActivity.accountLoginHistory(id, query.limit);
  }

  @Get("groups")
  @ApiOkResponse({ description: "Permission groups and their assigned permissions." })
  findGroups() {
    return this.groups.list();
  }

  @Get("groups/:id/history")
  @ApiOkResponse({ description: "What was changed in one permission group, newest first." })
  findGroupHistory(@Param("id") id: string, @Query() query: PermissionGroupHistoryQueryDto) {
    return this.groups.history(id, query);
  }

  @Post("groups")
  @ApiOkResponse({ description: "Create a permission group." })
  createGroup(@Body() body: CreatePermissionGroupDto, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.createGroup(body, user.account?.employeeId ?? undefined);
  }

  @Patch("groups/:id")
  @ApiOkResponse({ description: "Update a permission group and its permission keys." })
  updateGroup(@Param("id") id: string, @Body() body: UpdatePermissionGroupDto, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.updateGroup(id, body, user.account?.employeeId ?? undefined);
  }

  @Post("groups/:id/archive")
  @ApiOkResponse({ description: "Archive an unused custom permission group without deleting audit history." })
  archiveGroup(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.archiveGroup(id, user.account?.employeeId ?? undefined);
  }

  @Post("groups/:id/restore")
  @ApiOkResponse({ description: "Restore an archived permission group so it can be assigned again." })
  restoreGroup(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.restoreGroup(id, user.account?.employeeId ?? undefined);
  }

  @Delete("groups/:id")
  @ApiOkResponse({ description: "Permanently delete an unused custom permission group." })
  deleteGroup(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.deleteGroup(id, user.account?.employeeId ?? undefined);
  }

  @Get("permissions")
  @ApiOkResponse({ description: "Permission catalog used by roles and custom overrides." })
  findPermissions() {
    return this.accountAccessService.findPermissions();
  }

  @Post("permissions")
  @ApiOkResponse({ description: "Create a permission definition in the catalog." })
  createPermission(@Body() body: CreatePermissionDefinitionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.createPermissionDefinition(body, user.account?.employeeId ?? undefined);
  }

  @Patch("permissions/:key")
  @ApiOkResponse({ description: "Update a permission definition label, category, scope, or ordering." })
  updatePermission(
    @Param("key") key: string,
    @Body() body: UpdatePermissionDefinitionDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.accountAccessService.updatePermissionDefinition(key, body, user.account?.employeeId ?? undefined);
  }

  @Delete("permissions/:key")
  @ApiOkResponse({ description: "Delete an unused permission definition from the catalog." })
  deletePermission(@Param("key") key: string, @CurrentUser() user: AuthenticatedUser) {
    return this.accountAccessService.deletePermissionDefinition(key, user.account?.employeeId ?? undefined);
  }
}
