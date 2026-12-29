import { BadRequestException, Controller, Get, Header, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";

const management = "permission.payroll.manage";
const actions = new Map([
  ["cycles", "payroll_cycle.summary.export"], ["templates", "payroll_template.export"], ["products", "payroll_product.export"]
]);
const limit = 50;

// "Lịch sử export" of the three payroll lists. Their files go straight to the browser and are never stored, so the audit log is the history.
@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-exports")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(management)
@RequireTwoFactorStepUp("payroll")
export class PayrollExportsController {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService) {}

  @Get()
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  async list(@CurrentUser() user: AuthenticatedUser, @Query("kind") kind: string, @Query("page") requested = "1") {
    const action = actions.get(kind);
    const page = Number(requested);
    if (!action || !Number.isSafeInteger(page) || page < 1 || page > 1_000_000) throw new BadRequestException("Danh sách export không hợp lệ.");
    // Like Trial, everyone's exports are listed; people who manage part of the company see their own.
    const everyone = (await this.scopes.resolve(user, [management])).level === "company";
    const where = { action, ...(everyone ? {} : { actorAccountId: user.account?.id ?? "" }) };
    const [total, logs] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
        select: { id: true, createdAt: true, afterValue: true, actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } } })
    ]);
    return { page, limit, total, items: logs.map((log) => {
      const after = (log.afterValue ?? {}) as { count?: number; cycleIds?: string[]; templateIds?: string[] };
      return { id: log.id, createdAt: log.createdAt, rowCount: after.count ?? after.cycleIds?.length ?? after.templateIds?.length ?? null,
        actor: log.actorAccount?.displayName ?? log.employee?.fullName ?? null };
    }) };
  }
}
