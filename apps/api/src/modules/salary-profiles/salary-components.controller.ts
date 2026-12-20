import { Body, ConflictException, Controller, Delete, ForbiddenException, Get, Header, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { CreateSalaryComponentDto, UpdateSalaryComponentDto } from "./salary-profiles.dto";
import { catalogAmount } from "../contracts/contract-catalog-rules";
import { SALARY_MANAGE_PERMISSIONS, SalaryProfilesService } from "./salary-profiles.service";

// PY-05 (minimal, Phase 4): salary and allowance items. Read by whoever builds profiles; changed by HR
// holding permission.salary.manage across the company.
@ApiTags("salary")
@UseGuards(JwtAuthGuard, PermissionGuard)
@ApiBearerAuth()
@Controller("salary-components")
export class SalaryComponentsController {
  constructor(
    private readonly salary: SalaryProfilesService,
    private readonly prisma: PrismaService,
    private readonly scope: DataScopeService,
    private readonly pii: PiiCipherService
  ) {}

  private async defaultAccess({ account }: AuthenticatedUser) {
    if (!account || account.accountStatus !== "active") return null;
    if (account.adminRole === "system_admin") return "company";
    const grants = await this.scope.grantsFor(account.id, SALARY_MANAGE_PERMISSIONS);
    if (grants.some(grant => grant.scope === "company")) return "company";
    return grants.length ? "active" : null;
  }

  private async requireCompany(user: AuthenticatedUser) {
    if (await this.defaultAccess(user) !== "company") {
      throw new ForbiddenException("Cần quyền quản lý lương toàn công ty để sửa danh mục thành phần lương.");
    }
  }

  @Get()
  @Header("Cache-Control", "private, no-store")
  @RequireAnyPermission("employees.department.manage", "system.accounts.manage", "permission.salary.view", "permission.salary.manage")
  @ApiOkResponse({ description: "Salary and allowance items." })
  async list(@CurrentUser() user: AuthenticatedUser, @Query("includeArchived") includeArchived?: string) {
    const rows = await this.salary.listComponents(includeArchived === "true");
    // Defaults are catalog data for salary editors, never employee pay. Keep
    // the original non-financial response for other users of the picker.
    if (!rows.length) return rows;
    const access = await this.defaultAccess(user);
    if (!access) return rows;
    const ids = rows.filter(row => access === "company" || row.status === "active").map(row => row.id);
    if (!ids.length) return rows;
    const settings = await this.prisma.contractComponentSettings.findMany({
      where: { id: { in: ids } }, select: { id: true, amount: true, unit: true }
    });
    const defaults = new Map(settings.map(item => [item.id, item]));
    return rows.map(row => {
      if (access !== "company" && row.status !== "active") return row;
      const setting = defaults.get(row.id);
      return {
        ...row, unit: setting?.unit ?? null,
        amount: setting?.amount == null ? null : this.pii.decryptAmount(setting.amount, catalogAmount)
      };
    });
  }

  @Post()
  @RequireAnyPermission("permission.salary.manage")
  @ApiOkResponse({ description: "Create a salary or allowance item." })
  async create(@Body() body: CreateSalaryComponentDto, @CurrentUser() user: AuthenticatedUser) {
    await this.requireCompany(user);
    return this.salary.createComponent(body, user);
  }

  // The older PY-05 dialog has no contract amount, unit or row version.
  // Keep its insurance/description controls but require the versioned
  // catalog endpoint for changes to managed identities or tax defaults.
  private async checkContractSettings(id: string, user: AuthenticatedUser, body?: UpdateSalaryComponentDto) {
    await this.requireCompany(user);
    const item = await this.prisma.salaryComponent.findUnique({
      where: { id }, select: { name: true, code: true, kind: true, taxable: true, contractSettings: { select: { id: true } } }
    });
    if (!item?.contractSettings) return;
    if (!body || (body.kind !== undefined && body.kind !== item.kind) || (body.code !== undefined && body.code !== item.code) ||
        (body.name !== undefined && body.name?.trim() !== item.name) ||
        (item.kind === "allowance" && body.taxable !== undefined && body.taxable !== item.taxable)) {
      throw new ConflictException("Khoản này thuộc danh mục hợp đồng. Vui lòng chỉnh sửa tại " +
        (item.kind === "allowance" ? "Loại phụ cấp." : "Hình thức lương."));
    }
  }

  @Patch(":id")
  @RequireAnyPermission("permission.salary.manage")
  @ApiOkResponse({ description: "Edit or archive a salary or allowance item." })
  async update(@Param("id") id: string, @Body() body: UpdateSalaryComponentDto, @CurrentUser() user: AuthenticatedUser) {
    await this.checkContractSettings(id, user, body);
    return this.salary.updateComponent(id, body, user);
  }

  @Delete(":id")
  @RequireAnyPermission("permission.salary.manage")
  @ApiOkResponse({ description: "Delete an item no salary profile uses." })
  async remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.checkContractSettings(id, user);
    return this.salary.deleteComponent(id, user);
  }
}
