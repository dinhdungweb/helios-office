import { Controller, Get, Header, Param, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { payrollAmounts } from "./payroll-money";
import { payrollViewerPolicy } from "./payroll-viewer-policy";

const keys = ["permission.payroll.view", "permission.payroll.manage"];

@ApiBearerAuth()
@ApiTags("payroll")
@Controller("employees")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireTwoFactorStepUp("payroll")
export class EmployeePayrollHistoryController {
  constructor(
    private readonly db: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService,
    private readonly audit: AuditService,
  ) {}

  @Get(":id/payroll-history")
  @RequireAnyPermission(...keys)
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async history(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const scope = this.scopes.employeeWhere(await this.scopes.resolve(user, keys));
    const published = { deletedAt: null, status: "published" as const };
    const cycles = await this.db.payrollCycle.findMany({
      where: { ...published, items: { some: { employeeId: id, employee: scope } } },
      select: { id: true, configuration: true },
    });
    if (!cycles.length) return [];
    const viewer = await payrollViewerPolicy(
      this.db,
      user,
      cycles.map((c) => c.configuration),
    );
    const rows = await this.db.payrollItem.findMany({
      where: {
        employeeId: id,
        employee: scope,
        payrollCycle: published,
        OR: cycles.map((c) => ({ payrollCycleId: c.id, employee: viewer(c.configuration) ?? {} })),
      },
      select: {
        amountsCipher: true,
        netAmount: true,
        grossAmount: true,
        currency: true,
        payrollCycle: { select: { id: true, name: true, periodStart: true, periodEnd: true } },
      },
      orderBy: [{ payrollCycle: { periodStart: "desc" } }, { payrollCycleId: "asc" }],
    });
    const result = rows.flatMap((row) => {
      if (!row.amountsCipher && row.netAmount == null) return [];
      const { gross, net } = payrollAmounts(this.pii, row);
      return [
        { ...row.payrollCycle, currency: row.currency, gross: gross?.toFixed() ?? null, net: net.toFixed() },
      ];
    });
    if (result.length)
      await this.db.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorAccountId: user.account!.id,
          actorId: user.account!.employeeId,
          entityType: "Employee",
          entityId: id,
          action: "employee.payroll_history.view",
          afterValue: { count: result.length },
        },
      });
    return result;
  }
}
