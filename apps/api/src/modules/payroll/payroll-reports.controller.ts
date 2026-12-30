import { BadRequestException, Body, Controller, ForbiddenException, Get, Header, NotFoundException, Param, Put, Query, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { writeWorkbook, XLSX_MIME_TYPE } from "../../common/import-export/spreadsheet";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { employeeEmploymentFacts } from "../employees/employee-employment-facts";
import { EMPLOYMENT_STATUS_LABELS, TEMPORARY_EMPLOYMENT_STATUSES, type EmployeeEmploymentStatus } from "../employees/employee-employment-timeline";
import { openPayrollCalculation, openPayrollImportData, payrollAmounts } from "./payroll-money";
import {
  isMonthReport, isPayrollReportKey, payrollReportFigures, payrollReportGrid, payrollReportHeading, payrollReports, type PayrollReportEntry, type PayrollReportKey
} from "./payroll-reports";
import { linksPayrollSummary } from "./payroll-summary-link";

const manage = "permission.payroll.manage";
const statuses = ["LEAVE", ...Object.keys(EMPLOYMENT_STATUS_LABELS)];
const personSelect = { id: true, code: true, fullName: true } as const;

export class PayrollReportQueryDto {
  @IsOptional() @Matches(/^20\d{2}$/) year?: string;
  @IsOptional() @Matches(/^(?:[1-9]|1[0-2])$/) month?: string;
  @IsOptional() @Matches(/^(?:\d|10)$/) level?: string;
  // Comma-separated department ids.
  @IsOptional() @IsString() @MaxLength(4000) departments?: string;
  // "LEAVE" stands for every kind of temporary leave.
  @IsOptional() @IsIn(statuses) status?: string;
  // The keyword of the payroll, for "Theo lương thực nhận".
  @IsOptional() @IsString() @MaxLength(100) keyword?: string;
  @IsOptional() @IsString() @MaxLength(120) q?: string;
}

export class PayrollReportViewersDto {
  @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) employeeIds!: string[];
}

const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

// No RequirePermissions: like 1Office, a report also opens for the people listed as its viewers.
@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-reports")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireTwoFactorStepUp("payroll")
export class PayrollReportsController {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService, private readonly audit: AuditService) {}

  @Get()
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  async list(@CurrentUser() user: AuthenticatedUser) {
    const access = await this.access(user);
    const own = user.account?.employeeId;
    const [rows, people] = await Promise.all([
      this.prisma.payrollReportViewer.findMany({ select: { reportKey: true, employee: { select: personSelect } }, orderBy: { createdAt: "asc" } }),
      access.canManage ? this.prisma.employee.findMany({ where: { status: { not: "resigned" } }, select: personSelect, orderBy: { code: "asc" } }) : []
    ]);
    const items = payrollReports.map((report) => ({ ...report, viewers: rows.filter(({ reportKey }) => reportKey === report.key).map(({ employee }) => employee) }))
      .filter(({ viewers }) => access.scope || viewers.some(({ id }) => id === own))
      .map((item) => access.canManage ? item : { ...item, viewers: item.viewers.filter(({ id }) => id === own) });
    return { canManage: access.canManage, items, people };
  }

  @Get(":key")
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  detail(@CurrentUser() user: AuthenticatedUser, @Param("key") key: string, @Query() query: PayrollReportQueryDto) {
    return this.report(user, key, query);
  }

  @Get(":key/export")
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  async export(@CurrentUser() user: AuthenticatedUser, @Param("key") key: string, @Query() query: PayrollReportQueryDto) {
    const report = await this.report(user, key, query);
    const headerGroups: { title: string; first: number; last: number }[] = [];
    report.columns.forEach(({ group }, index) => {
      const last = headerGroups.at(-1);
      if (group && last?.title === group && last.last === index) last.last = index + 1;
      else if (group) headerGroups.push({ title: group, first: index + 1, last: index + 1 });
    });
    const body = await writeWorkbook([{ title: "Sheet1", ...(headerGroups.length && { headerGroups }),
      columns: report.columns.map(({ key, label, text }) => ({ key, header: label, width: text && key !== "code" ? 32 : undefined })),
      rows: report.rows.map(({ cells }) => Object.fromEntries(report.columns.map(({ key, text }) => [key, text ? cells[key] : Number(cells[key])]))) }]);
    await this.prisma.auditLog.create({ data: { ...this.audit.contextFields(), actorId: user.account?.employeeId, actorAccountId: user.account?.id,
      action: "payroll_report.export", entityType: "PayrollReport", entityId: report.key, afterValue: { heading: report.heading, count: report.rows.length } } });
    const period = isMonthReport(report.key) ? `${String(report.month).padStart(2, "0")}-${report.year}` : report.year;
    return new StreamableFile(body, { type: XLSX_MIME_TYPE, disposition: `attachment; filename="bao-cao-luong-${report.key}-${period}.xlsx"` });
  }

  // 1Office "Cập nhật người xem báo cáo": the list replaces the one before it.
  @Put(":key/viewers")
  @SkipAudit()
  async setViewers(@CurrentUser() user: AuthenticatedUser, @Param("key") key: string, @Body() input: PayrollReportViewersDto) {
    if (!(await this.access(user)).canManage) throw new ForbiddenException("Cần quyền quản lý bảng lương phạm vi công ty.");
    if (!isPayrollReportKey(key)) throw new NotFoundException("Không tìm thấy báo cáo lương.");
    const employeeIds = [...new Set(input.employeeIds)];
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`payroll-report-viewers:${key}`}))`;
      if (await tx.employee.count({ where: { id: { in: employeeIds } } }) !== employeeIds.length) throw new BadRequestException("Có người xem không tồn tại.");
      const before = await tx.payrollReportViewer.findMany({ where: { reportKey: key }, select: { employeeId: true } });
      await tx.payrollReportViewer.deleteMany({ where: { reportKey: key, employeeId: { notIn: employeeIds } } });
      await tx.payrollReportViewer.createMany({ data: employeeIds.map((employeeId) => ({ reportKey: key, employeeId, createdById: user.account?.id })), skipDuplicates: true });
      await tx.auditLog.create({ data: { ...this.audit.contextFields(), actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        action: "payroll_report.viewers.update", entityType: "PayrollReport", entityId: key,
        beforeValue: { employeeIds: before.map(({ employeeId }) => employeeId) }, afterValue: { employeeIds } } });
      return { count: employeeIds.length };
    });
  }

  // `scope` is what a payroll manager may see; null for everyone else.
  private async access(user: AuthenticatedUser) {
    const { account } = user;
    const manager = account && (account.adminRole === "system_admin" || (await this.scopes.grantsFor(account.id, [manage])).length > 0);
    const scope = manager ? await this.scopes.resolve(user, [manage]) : null;
    return { scope, canManage: scope?.level === "company" };
  }

  private async report(user: AuthenticatedUser, key: string, query: PayrollReportQueryDto) {
    if (!isPayrollReportKey(key)) throw new NotFoundException("Không tìm thấy báo cáo lương.");
    const { scope, canManage } = await this.access(user);
    const employeeId = user.account?.employeeId;
    // "Quyền xem: Tất cả": a viewer sees the report of the whole company.
    const viewer = scope?.level !== "company" && employeeId
      ? await this.prisma.payrollReportViewer.findUnique({ where: { reportKey_employeeId: { reportKey: key, employeeId } }, select: { id: true } }) : null;
    if (!scope && !viewer) throw new ForbiddenException("Bạn chưa được cấp quyền xem báo cáo này.");
    return { ...await this.grid(key, query, viewer || !scope ? {} : this.scopes.viaEmployee(scope)), canManage };
  }

  private async grid(key: PayrollReportKey, query: PayrollReportQueryDto, itemScope: ReturnType<DataScopeService["viaEmployee"]>) {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    const year = query.year ?? today.slice(0, 4), month = Number(query.month ?? today.slice(5, 7));
    const monthly = isMonthReport(key), yearNumber = Number(year);
    // Like "Thuế TNCN": locked payrolls that go to the summary payroll of the company.
    const [found, departments] = await Promise.all([
      this.prisma.payrollCycle.findMany({ where: { deletedAt: null, status: { in: ["locked", "reviewing", "approved", "published"] },
        periodStart: { gte: new Date(Date.UTC(yearNumber, monthly ? month - 1 : 0)), lt: new Date(monthly ? Date.UTC(yearNumber, month) : Date.UTC(yearNumber + 1, 0)) } },
        select: { periodStart: true, configuration: true, configurationKeyword: true, importedKeyword: true, pinnedTemplate: { select: { columns: true, template: { select: { code: true } } } },
          items: { where: { currency: "VND", ...itemScope }, select: { employeeId: true, amountsCipher: true, grossAmount: true, netAmount: true, calculationCipher: true, importedDataCipher: true } } } }),
      this.prisma.department.findMany({ select: { id: true, name: true, parentId: true, archivedAt: true }, orderBy: { name: "asc" } })
    ]);
    const cycles = found.filter(({ configuration }) => linksPayrollSummary(configuration))
      .map((cycle) => ({ ...cycle, keyword: cycle.configurationKeyword ?? cycle.importedKeyword ?? cycle.pinnedTemplate?.template.code ?? "" }));
    const keywords = [...new Set(cycles.map(({ keyword }) => keyword).filter(Boolean))].sort();
    const sources = key === "received" && query.keyword ? cycles.filter(({ keyword }) => keyword === query.keyword) : cycles;

    const ids = [...new Set(sources.flatMap(({ items }) => items.map(({ employeeId }) => employeeId)))];
    const [employees, facts] = await Promise.all([
      this.prisma.employee.findMany({ where: { id: { in: ids } }, select: { ...personSelect, departmentId: true } }),
      key === "received" && query.status ? employeeEmploymentFacts(this.prisma, ids, today) : null
    ]);
    const roots = [...new Set((query.departments ?? "").split(",").filter(Boolean))];
    const parents = new Map(departments.map(({ id, parentId }) => [id, parentId]));
    const chosen = (departmentId: string) => {
      const visited = new Set<string>();
      for (let id: string | null | undefined = departmentId; id && !visited.has(id); id = parents.get(id)) {
        if (roots.includes(id)) return true;
        visited.add(id);
      }
      return false;
    };
    // Department reports keep everyone, so the shares still compare with the whole company.
    const byDepartment = monthly || key === "year";
    const term = plain(query.q?.trim() ?? "");
    const status = (id: string) => {
      const value: EmployeeEmploymentStatus | undefined = facts?.get(id)?.status;
      return !facts || value === query.status || query.status === "LEAVE" && !!value && TEMPORARY_EMPLOYMENT_STATUSES.has(value);
    };
    const people = employees.filter((row) => (byDepartment || !roots.length || chosen(row.departmentId)) && status(row.id)
      && (byDepartment || key === "ratio" || !term || plain(`${row.code} ${row.fullName}`).includes(term)))
      .sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
    const directory = new Map(people.map((row) => [row.id, row]));
    const entries = sources.flatMap((cycle) => cycle.items.flatMap((item): PayrollReportEntry[] => {
      const person = directory.get(item.employeeId);
      if (!person) return [];
      const { gross, net } = payrollAmounts(this.pii, item);
      const values = { ...openPayrollImportData(this.pii, item.importedDataCipher), ...openPayrollCalculation(this.pii, item.calculationCipher)?.totals };
      return [{ employeeId: person.id, departmentId: person.departmentId, month: cycle.periodStart.getUTCMonth() + 1,
        ...payrollReportFigures(values, (cycle.pinnedTemplate?.columns ?? []) as { key: string; source?: string; value?: string }[], { gross: gross?.toFixed() ?? null, net: net.toFixed() }) }];
    }));
    // An archived department only stays while someone paid in this period still belongs to it.
    const paid = new Set(entries.map(({ departmentId }) => departmentId));
    const tree = departments.filter(({ id, archivedAt }) => !archivedAt || paid.has(id)).map(({ id, name, parentId }) => ({ id, name, parentId }));
    const grid = payrollReportGrid(key, { entries, people: people.map(({ id, code, fullName }) => ({ id, code, name: fullName })), departments: tree, roots,
      level: query.level === undefined ? null : Number(query.level) });
    return { key, year, month, heading: payrollReportHeading(key, year, month), departments: tree, keywords, ...grid };
  }
}
