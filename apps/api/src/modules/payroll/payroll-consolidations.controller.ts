import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Header, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsObject, IsString, IsUUID, Matches, MaxLength, ValidateNested } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { PayrollDecimal } from "./payroll-expression";
import { payrollAmounts } from "./payroll-money";
import { linksPayrollSummary } from "./payroll-summary-link";

const manage = "permission.payroll.manage";
const finalCycles = { deletedAt: null, status: { in: ["approved", "published"] }, items: { some: {} } } satisfies Prisma.PayrollCycleWhereInput;
const company = { permissionStructure: "company", archivedAt: null } satisfies Prisma.DepartmentWhereInput;

class PayrollSourceDto {
  @IsUUID() cycleId!: string;
  @IsString() @MaxLength(100) @Matches(/\S/) companyId!: string;
}

class CreateConsolidationDto {
  @IsString() @MaxLength(160) @Matches(/\S/) name!: string;
  @IsString() @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) month!: string;
  @IsArray() @ArrayMinSize(2) @ArrayMaxSize(25) @ArrayUnique((source: PayrollSourceDto) => source?.cycleId)
  @IsObject({ each: true }) @ValidateNested({ each: true }) @Type(() => PayrollSourceDto)
  sources!: PayrollSourceDto[];
}

type ReportSource = { cycleId: string; companyId: string; companyName: string; cycleName: string };
type Total = { companyId: string; companyName: string; currency: string; people: Set<string>; net: Prisma.Decimal; gross: Prisma.Decimal | null };

function accumulate(groups: Map<string, Total>, key: string, companyId: string, companyName: string,
  currency: string, employeeId: string, net: Prisma.Decimal, gross: Prisma.Decimal | null) {
  const total = groups.get(key) ?? { companyId, companyName, currency, people: new Set<string>(),
    net: new PayrollDecimal(0), gross: new PayrollDecimal(0) };
  total.people.add(employeeId);
  total.net = total.net.plus(net);
  total.gross = gross === null || total.gross === null ? null : total.gross.plus(gross);
  groups.set(key, total);
}

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-consolidations")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(manage)
@RequireTwoFactorStepUp("payroll")
export class PayrollConsolidationsController {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService, private readonly audit: AuditService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async list(@CurrentUser() user: AuthenticatedUser) {
    await this.requireCompanyScope(user);
    const [reports, cycles, companies] = await Promise.all([
      this.prisma.payrollConsolidation.findMany({ orderBy: [{ month: "desc" }, { createdAt: "desc" }] }),
      this.prisma.payrollCycle.findMany({ where: finalCycles, orderBy: [{ periodStart: "desc" }, { name: "asc" }],
        select: { id: true, name: true, periodStart: true, configuration: true } }),
      this.prisma.department.findMany({ where: company, orderBy: { name: "asc" }, select: { id: true, name: true } })
    ]);
    return { reports, companies, cycles: cycles.filter(row => linksPayrollSummary(row.configuration))
      .map(({ periodStart, id, name }) => ({ id, name, month: periodStart.toISOString().slice(0, 7) })) };
  }

  @Post()
  @SkipAudit()
  async create(@CurrentUser() user: AuthenticatedUser, @Body() input: CreateConsolidationDto) {
    await this.requireCompanyScope(user);
    const companyIds = [...new Set(input.sources.map(({ companyId }) => companyId))];
    if (companyIds.length < 2) throw new BadRequestException("Chọn kỳ nguồn từ ít nhất hai công ty.");
    return this.prisma.$transaction(async (tx) => {
      const [cycles, companies] = await Promise.all([
        tx.payrollCycle.findMany({ where: { ...finalCycles, id: { in: input.sources.map(({ cycleId }) => cycleId) } },
          select: { id: true, name: true, periodStart: true, configuration: true } }),
        tx.department.findMany({ where: { ...company, id: { in: companyIds } }, select: { id: true, name: true } })
      ]);
      if (companies.length !== companyIds.length) throw new BadRequestException("Chọn công ty đã cấu hình trong sơ đồ tổ chức.");
      if (cycles.length !== input.sources.length || cycles.some(({ periodStart, configuration }) => periodStart.toISOString().slice(0, 7) !== input.month || !linksPayrollSummary(configuration))) {
        throw new ConflictException("Chỉ chọn kỳ đã duyệt hoặc đã công bố trong cùng tháng và có liên kết bảng tổng hợp.");
      }
      const cycleNames = new Map(cycles.map(({ id, name }) => [id, name]));
      const companyNames = new Map(companies.map(({ id, name }) => [id, name]));
      const sources: ReportSource[] = input.sources.map(({ cycleId, companyId }) => ({
        cycleId, companyId, companyName: companyNames.get(companyId)!, cycleName: cycleNames.get(cycleId)!
      }));
      const report = await tx.payrollConsolidation.create({ data: { name: input.name.trim(), month: input.month, sources } });
      await tx.auditLog.create({ data: { ...this.audit.contextFields(), actorAccountId: user.account?.id, actorId: user.account?.employeeId,
        entityType: "PayrollConsolidation", entityId: report.id, action: "payroll_consolidation.create",
        afterValue: { month: input.month, sources: input.sources.map(({ cycleId, companyId }) => ({ cycleId, companyId })) } } });
      return { id: report.id };
    });
  }

  @Get(":id")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async detail(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    await this.requireCompanyScope(user);
    const report = await this.prisma.payrollConsolidation.findUnique({ where: { id } });
    if (!report) throw new NotFoundException("Không tìm thấy bảng lương tổng hợp.");
    const sources = report.sources as unknown as ReportSource[];
    const byCycle = new Map(sources.map((source) => [source.cycleId, source]));
    const cycles = await this.prisma.payrollCycle.findMany({ where: { ...finalCycles, id: { in: [...byCycle.keys()] } },
      select: { id: true, items: { select: { id: true, amountsCipher: true, grossAmount: true, netAmount: true, currency: true,
        employee: { select: { id: true, code: true, fullName: true } } }, orderBy: { employee: { fullName: "asc" } } } } });
    if (cycles.length !== sources.length) throw new ConflictException("Một kỳ nguồn không còn ở trạng thái có thể tổng hợp.");
    const totals = new Map<string, Total>();
    const companyTotals = new Map<string, Total>();
    const people = new Set<string>();
    const rows = cycles.flatMap(({ id: cycleId, items }) => {
      const source = byCycle.get(cycleId)!;
      return items.map((item) => {
        const key = JSON.stringify([source.companyId, item.currency]);
        const { net, gross } = payrollAmounts(this.pii, item);
        accumulate(companyTotals, key, source.companyId, source.companyName, item.currency, item.employee.id, net, gross);
        accumulate(totals, item.currency, "", "Tổng cộng", item.currency, item.employee.id, net, gross);
        people.add(item.employee.id);
        return { ...source, id: item.id, code: item.employee.code, name: item.employee.fullName, currency: item.currency,
          gross: gross?.toFixed() ?? null, net: net.toFixed() };
      });
    });
    return { ...report, sources, employeeCount: people.size, rows: rows.sort((a, b) =>
      a.companyName.localeCompare(b.companyName, "vi") || a.name.localeCompare(b.name, "vi")),
      totals: [...companyTotals.values(), ...totals.values()].map(({ people: group, net, gross, ...entry }) =>
        ({ ...entry, count: group.size, net: net.toFixed(), gross: gross?.toFixed() ?? null })) };
  }

  private async requireCompanyScope(user: AuthenticatedUser) {
    if ((await this.scopes.resolve(user, [manage])).level !== "company") {
      throw new ForbiddenException("Cần quyền quản lý bảng lương phạm vi công ty.");
    }
  }
}
