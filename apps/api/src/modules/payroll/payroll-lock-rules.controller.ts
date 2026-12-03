import { Body, ConflictException, Controller, Delete, ForbiddenException, Get, Header, NotFoundException, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { lockRuleTemplates, payrollLockRulesKey as key, PayrollLockRuleDto, readPayrollLockRules, validatePayrollLockRule, type PayrollLockRule } from "./payroll-lock-rules";

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-settings/lock-rules")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollLockRulesController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async list(@CurrentUser() user: AuthenticatedUser) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException();
    const [rules, templates] = await Promise.all([readPayrollLockRules(this.prisma), lockRuleTemplates(this.prisma)]);
    return { rules, templates };
  }

  @Post()
  @SkipAudit()
  create(@CurrentUser() user: AuthenticatedUser, @Body() input: PayrollLockRuleDto) {
    return this.change(user, "create", randomUUID(), input);
  }

  @Patch(":id")
  @SkipAudit()
  update(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() input: PayrollLockRuleDto) {
    return this.change(user, "update", id, input);
  }

  @Delete(":id")
  @SkipAudit()
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.change(user, "delete", id);
  }

  private change(user: AuthenticatedUser, action: "create" | "update" | "delete", id: string, input?: PayrollLockRuleDto) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException();
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))::text`;
      const rules = await readPayrollLockRules(tx);
      const previous = rules.find((value) => value.id === id);
      if (action !== "create" && !previous) throw new NotFoundException("Không tìm thấy cảnh báo.");
      if (action === "create" && rules.length >= 100) throw new ConflictException("Đã đạt giới hạn 100 cảnh báo.");
      if (input) await validatePayrollLockRule(tx, input);
      const rule: PayrollLockRule | undefined = input && { ...input, name: input.name.trim(), id };
      const next = rules.filter((value) => value.id !== id);
      if (rule) next.unshift(rule);
      const payload = next as unknown as Prisma.InputJsonValue;
      await tx.adminSetting.upsert({ where: { key }, update: { payload }, create: {
        key, tier: "module", module: "payroll", category: "Bảng lương", title: "Cảnh báo khi chốt lương",
        summary: "Quy tắc chặn chốt và cảnh báo theo loại bảng lương.", status: "configured", owner: "HCNS", controls: [], payload
      } });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorAccountId: user.account?.id, actorId: user.account?.employeeId,
        entityType: "PayrollLockRule", entityId: id, action: `payroll_lock_rule.${action}`,
        ...(previous && { beforeValue: previous as unknown as Prisma.InputJsonObject }),
        ...(rule && { afterValue: rule as unknown as Prisma.InputJsonObject })
      } });
      return { id };
    });
  }
}
