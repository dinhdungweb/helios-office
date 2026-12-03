import { Controller, Delete, ForbiddenException, Get, Header, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { getIntegrationKey, payrollIntegrationDigest, payrollIntegrationKey as key } from "./payroll-integration.guard";

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-settings/api-key")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollIntegrationSettingsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async status(@CurrentUser() user: AuthenticatedUser) {
    this.requireAdmin(user);
    const row = await getIntegrationKey(this.prisma);
    return { active: Boolean(row), createdAt: row?.createdAt ?? null };
  }

  @Post()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async rotate(@CurrentUser() user: AuthenticatedUser) {
    const account = this.requireAdmin(user);
    const token = `hp_${randomBytes(32).toString("base64url")}`;
    const createdAt = new Date().toISOString();
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))::text`;
      const payload = { digest: payrollIntegrationDigest(token).toString("hex"), ownerId: account.id, createdAt };
      await tx.adminSetting.upsert({ where: { key }, update: { payload }, create: { key, tier: "module", module: "payroll",
        category: "Bảng lương", title: "API bảng lương", summary: "Mã xác thực tích hợp.", status: "configured", owner: "HCNS", controls: [], payload } });
      await this.writeAudit(tx, user, "rotate");
    });
    return { token, active: true, createdAt };
  }

  @Delete()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async revoke(@CurrentUser() user: AuthenticatedUser) {
    this.requireAdmin(user);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))::text`;
      const row = await tx.adminSetting.deleteMany({ where: { key } });
      if (row.count) await this.writeAudit(tx, user, "revoke");
      return { active: false, createdAt: null };
    });
  }

  private requireAdmin(user: AuthenticatedUser) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException();
    return user.account;
  }

  private writeAudit(tx: Prisma.TransactionClient, user: AuthenticatedUser, action: "rotate" | "revoke") {
    return tx.auditLog.create({ data: { ...this.audit.contextFields(), actorAccountId: user.account?.id, actorId: user.account?.employeeId,
      action: `payroll_api_key.${action}`, entityType: "AdminSetting", entityId: key } });
  }
}
