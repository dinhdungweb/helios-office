import { Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { MAX_PAGE_SIZE } from "../../common/pagination/list-query";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AttendanceTemplateService } from "../attendance/attendance-template.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { assertPayrollAttendanceTemplate, capturePayrollTemplateSource, mergePayrollTemplateSource, payrollTemplateRows, payrollTemplateSource,
  payrollTemplateSourceLockedAt, type PayrollTemplateSource } from "./payroll-attendance-template-source";

// PY-08: like 1Office, a payroll takes the figures of an attendance board that is still open, and takes them again whenever it is recalculated.
@Injectable()
export class PayrollAttendanceSourceService {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService,
    private readonly boards: AttendanceTemplateService, private readonly pii: PiiCipherService) {}

  // The current figures of an open board; undefined once it is locked, because the locked copy is used then.
  // Reads many tables, so call it before opening a transaction.
  async open(user: AuthenticatedUser, templateId: string, month: string, employeeIds?: string[]): Promise<PayrollTemplateSource | undefined> {
    if (await this.lockedAt(templateId, month)) return undefined;
    const template = await assertPayrollAttendanceTemplate(this.prisma, this.scopes, user, templateId);
    const only = employeeIds?.length === 1
      ? await this.prisma.employee.findUnique({ where: { id: employeeIds[0] }, select: { code: true } }) : null;
    const page = (number: number) => this.boards.report(user, templateId, { month, page: number, limit: MAX_PAGE_SIZE, ...(only && { q: only.code }) }, true);
    const first = await page(1);
    const items = [...first.items];
    for (let number = 2; number <= first.pageCount; number++) items.push(...(await page(number)).items);
    return { version: 1, templateId, name: template.name, month, lockedAt: null, from: first.from, to: first.to, rows: payrollTemplateRows({ ...first, items }) };
  }

  // Brings the stored figures of these people up to date before they are calculated.
  async refresh(user: AuthenticatedUser, cycleId: string, employeeIds: string[]) {
    const cycle = await this.prisma.payrollCycle.findUnique({ where: { id: cycleId, deletedAt: null }, select: { status: true, application: true } });
    const source = cycle?.status === "draft" ? payrollTemplateSource(cycle.application) : null;
    if (!source || !employeeIds.length) return;
    const lockedAt = await this.lockedAt(source.templateId, source.month);
    if (lockedAt && employeeIds.every((id) => payrollTemplateSourceLockedAt(source, id) === lockedAt)) return;
    const open = lockedAt ? undefined : await this.open(user, source.templateId, source.month, employeeIds);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "PayrollCycle" WHERE "id" = ${cycleId} FOR UPDATE`;
      const current = await tx.payrollCycle.findUnique({ where: { id: cycleId, deletedAt: null }, select: { status: true, application: true } });
      const stored = current?.status === "draft" ? payrollTemplateSource(current.application) : null;
      if (!stored) return;
      const latest = await capturePayrollTemplateSource(tx, this.scopes, user, source.templateId, source.month, this.pii, open);
      const attendanceTemplate = mergePayrollTemplateSource(stored, latest, employeeIds);
      await tx.payrollCycle.update({ where: { id: cycleId }, data: {
        application: { ...(current!.application as Prisma.JsonObject), attendanceTemplate } as unknown as Prisma.InputJsonObject,
        lockedAttendanceAt: attendanceTemplate.lockedAt ? new Date(attendanceTemplate.lockedAt) : null
      } });
    }, { timeout: 30_000 });
  }

  private async lockedAt(templateId: string, month: string) {
    const period = await this.prisma.attendanceTemplatePeriod.findUnique({ where: { templateId_month: { templateId, month } }, select: { lockedAt: true } });
    return period?.lockedAt?.toISOString() ?? null;
  }
}
