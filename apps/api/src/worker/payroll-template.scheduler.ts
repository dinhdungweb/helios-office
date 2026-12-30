import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { isDeepStrictEqual } from "node:util";
import { DataScopeService } from "../common/data-scope/data-scope.service";
import { PrismaService } from "../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../modules/auth/auth.types";
import { PayrollCalculationRunsService } from "../modules/payroll/payroll-calculation-runs.service";
import { PayrollCyclesService } from "../modules/payroll/payroll-cycles.service";
import { templateDefaults } from "../modules/payroll/payroll-template-configuration";
import { scheduledPayrollMonths } from "../modules/payroll/payroll-template-schedule";

@Injectable()
export class PayrollTemplateScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(PayrollTemplateScheduler.name);
  private timer?: NodeJS.Timeout;
  private stopped = false;
  private running = false;
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly cycles: PayrollCyclesService,
    private readonly runs: PayrollCalculationRunsService) {}
  onModuleInit() { this.timer = setTimeout(() => void this.tick(), 0); }
  onApplicationShutdown() { this.stopped = true; clearTimeout(this.timer); }
  private async tick() {
    try { await this.run(); } catch { this.logger.warn("Chưa hoàn tất kiểm tra lịch tạo bảng lương."); }
    finally { if (!this.stopped) this.timer = setTimeout(() => void this.tick(), 30 * 60_000); }
  }
  async run(now = new Date()) {
    if (this.running) return;
    this.running = true;
    try {
      const templates = await this.prisma.payrollTemplate.findMany({ where: { archivedAt: null }, select: { id: true, currentVersion: true } });
      for (const template of templates) {
        if (this.stopped) break;
        const version = await this.prisma.payrollTemplateVersion.findUnique({ where: { templateId_number: { templateId: template.id, number: template.currentVersion } }, select: { configuration: true } });
        const schedule = templateDefaults(version?.configuration)?.autoCreate;
        if (!scheduledPayrollMonths(schedule, now).length) continue;
        // Act for the Admin who saved this version; recheck the live account and grants on every tick.
        const audit = await this.prisma.auditLog.findFirst({ where: { entityType: "PayrollTemplate", entityId: template.id,
          action: { in: ["payroll_template.create", "payroll_template.update"] }, afterValue: { path: ["version"], equals: template.currentVersion } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { actorAccountId: true, createdAt: true } });
        if (!audit?.actorAccountId) continue;
        // A rename/column edit must not reset an unchanged schedule and lose a pending retry.
        const history = await this.prisma.payrollTemplateVersion.findMany({ where: { templateId: template.id, number: { lt: template.currentVersion } },
          orderBy: { number: "desc" }, select: { number: true, configuration: true } });
        let enabledVersion = template.currentVersion;
        for (const previous of history) {
          if (!isDeepStrictEqual(templateDefaults(previous.configuration)?.autoCreate, schedule)) break;
          enabledVersion = previous.number;
        }
        const enabled = enabledVersion === template.currentVersion ? audit : await this.prisma.auditLog.findFirst({
          where: { entityType: "PayrollTemplate", entityId: template.id, action: { in: ["payroll_template.create", "payroll_template.update"] },
            afterValue: { path: ["version"], equals: enabledVersion } }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { createdAt: true } });
        if (!enabled) continue;
        // Months that passed while the template was inactive are not created when it is switched back on.
        const activated = await this.prisma.auditLog.findFirst({ where: { entityType: "PayrollTemplate", entityId: template.id, action: "payroll_template.activate" },
          orderBy: { createdAt: "desc" }, select: { createdAt: true } });
        const since = activated && activated.createdAt > enabled.createdAt ? activated.createdAt : enabled.createdAt;
        const months = scheduledPayrollMonths(schedule, now, since);
        if (!months.length) continue;
        const account = await this.prisma.userAccount.findUnique({ where: { id: audit.actorAccountId }, select: { id: true, email: true, displayName: true,
          employee: { select: { id: true } }, adminRole: true, accountStatus: true } });
        if (!account || account.accountStatus !== "active") continue;
        const grants = await this.scopes.grantsFor(account.id, ["permission.payroll.manage"]);
        if (account.adminRole !== "system_admin" && !grants.length) continue;
        const user: AuthenticatedUser = { sub: account.id, roles: [], claims: {}, account: { ...account, employeeId: account.employee?.id ?? null, effectivePermissionKeys: grants.map(grant => grant.key) } };
        for (const month of months) {
          if (await this.exists(template.id, month)) continue;
          try {
            const cycle = await this.cycles.create(user, { templateId: template.id, templateVersion: template.currentVersion, month });
            await this.runs.calculateNew(user, cycle.id);
          }
          catch {
            if (!await this.exists(template.id, month)) this.logger.warn(`Chưa tự tạo được kỳ ${month} của mẫu ${template.id}; sẽ thử lại sau khi nguồn công và phạm vi hợp lệ.`);
          }
        }
      }
    } finally { this.running = false; }
  }
  private async exists(templateId: string, month: string) {
    return Boolean(await this.prisma.payrollCycle.findFirst({ where: { templateId, periodStart: new Date(`${month}-01T00:00:00.000Z`), deletedAt: null }, select: { id: true } }));
  }
}
