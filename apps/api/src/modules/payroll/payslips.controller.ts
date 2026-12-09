import { PayrollCycleIdPipe } from "./payroll-cycle-id.pipe";
import { Controller, Get, Header, NotFoundException, Param, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { columnDisplay, type CycleConfiguration } from "./payroll-cycle-configuration";
import { openPayrollCalculation, payrollAmounts } from "./payroll-money";
import { readPayrollSettings, type PayrollSettings } from "./payroll-settings";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

const payrollMonth = new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "numeric" });

export function visibleCycle(settings: PayrollSettings): Prisma.PayrollCycleWhereInput {
  const parts = Object.fromEntries(payrollMonth.formatToParts(new Date()).map(({ type, value }) => [type, value]));
  const month = Number(parts.month) - 1;
  const year = Number(parts.year);
  return { deletedAt: null, showPayslip: true,
    status: { in: settings.allowDraftPayslip ? ["draft", "locked", "reviewing", "approved", "published"] : ["published"] },
    ...(settings.payslipMonths === null ? {} : { periodStart: {
      gte: new Date(Date.UTC(year, month - settings.payslipMonths, 1)), lt: new Date(Date.UTC(year, month, 1))
    } }) };
}

const cycleFields = { id: true, name: true, status: true, periodStart: true, periodEnd: true } as const;
const amountFields = { amountsCipher: true, netAmount: true, grossAmount: true, currency: true } as const;

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payslips/me")
@UseGuards(JwtAuthGuard)
@RequireTwoFactorStepUp("payroll")
export class PayslipsController {
  constructor(private readonly prisma: PrismaService, private readonly pii: PiiCipherService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async list(@CurrentUser() user: AuthenticatedUser) {
    const employeeId = user.account?.employeeId;
    if (!employeeId) return [];
    const settings = await readPayrollSettings(this.prisma);
    const rows = await this.prisma.payrollItem.findMany({ where: { employeeId, payrollCycle: visibleCycle(settings) },
      orderBy: [{ payrollCycle: { periodStart: "desc" } }, { payrollCycleId: "asc" }],
      select: { ...amountFields, payrollCycle: { select: cycleFields } } });
    return rows.map((row) => ({ ...row.payrollCycle, currency: row.currency, net: payrollAmounts(this.pii, row).net.toFixed() }));
  }

  @Get(":cycleId")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async detail(@CurrentUser() user: AuthenticatedUser, @Param("cycleId", PayrollCycleIdPipe) cycleId: string) {
    const employeeId = user.account?.employeeId;
    if (!employeeId) throw new NotFoundException("Không tìm thấy phiếu lương.");
    const settings = await readPayrollSettings(this.prisma);
    const row = await this.prisma.payrollItem.findFirst({ where: { employeeId, payrollCycleId: cycleId, payrollCycle: visibleCycle(settings) },
      select: { ...amountFields, calculationCipher: true, payrollCycle: { select: { ...cycleFields, configuration: true,
        pinnedTemplate: { select: { columns: true } } } } } });
    if (!row) throw new NotFoundException("Không tìm thấy phiếu lương.");
    const { configuration, pinnedTemplate, ...cycle } = row.payrollCycle;
    const approvedColumns = columnDisplay((pinnedTemplate?.columns ?? []) as unknown as PayrollPreviewColumnDto[], configuration as CycleConfiguration | null)
      .filter((column) => column.showOnPayslip);
    const snapshot = openPayrollCalculation(this.pii, row.calculationCipher);
    const values = (record: Record<string, string>) => approvedColumns.map(({ key, label }) => ({ key, label, value: record[key] ?? null }));
    const { gross, net } = payrollAmounts(this.pii, row);
    return { ...cycle, currency: row.currency, gross: gross?.toFixed() ?? null, net: net.toFixed(),
      values: snapshot ? values(snapshot.totals) : [],
      segments: settings.showPayslipSegments && snapshot && snapshot.segments.length > 1 ? snapshot.segments.map(values) : [] };
  }
}
