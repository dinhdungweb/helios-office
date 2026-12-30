import { BadRequestException, Controller, Get, Header, Query, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import { IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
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
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { legacyContractTypeNames } from "../contracts/contract-type-names";
import { SENSITIVE_VIEW_PERMISSIONS } from "../employee-records/employee-records.service";
import { openPayrollCalculation, openPayrollImportData } from "./payroll-money";
import { linksPayrollSummary } from "./payroll-summary-link";
import { writePayrollTaxForm } from "./payroll-tax-form";
import { companyOf, payrollTaxFigures, type PayrollTaxEntry, type PayrollTaxView } from "./payroll-tax";

const manage = "permission.payroll.manage";
// The sample company number a new installation starts with. It must never reach a tax form.
const sampleTaxCode = "0109998887";
const taxCodeField = { table: "Employee", column: "taxCode" };

export class PayrollTaxQueryDto {
  @IsOptional() @IsIn(["month", "quarter", "year"]) view?: PayrollTaxView;
  @IsOptional() @Matches(/^20\d{2}$/) year?: string;
  @IsOptional() @Matches(/^[1-4]$/) quarter?: string;
  @IsOptional() @Matches(/^(?:[1-9]|1[0-2])(?:,(?:[1-9]|1[0-2])){0,11}$/) months?: string;
  // Missing: the root company, like 1Office. Empty: every company.
  @IsOptional() @IsString() @MaxLength(100) company?: string;
  @IsOptional() @IsString() @MaxLength(120) q?: string;
}

export function payrollTaxPeriod(query: PayrollTaxQueryDto, now = new Date()) {
  const [thisYear, thisMonth] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" }).format(now).split("-");
  const view = query.view ?? "month", year = query.year ?? thisYear;
  const quarter = Number(query.quarter ?? Math.ceil(Number(thisMonth) / 3));
  const months = view === "year" ? Array.from({ length: 12 }, (_, index) => index + 1)
    : view === "quarter" ? [1, 2, 3].map((step) => (quarter - 1) * 3 + step)
      : [...new Set((query.months ?? String(Number(thisMonth))).split(",").map(Number))].sort((a, b) => a - b);
  return { view, year, quarter, months, keys: months.map((month) => `${year}-${String(month).padStart(2, "0")}`),
    label: view === "year" ? `năm ${year}` : view === "quarter" ? `quý ${quarter}/${year}` : `tháng ${months.map((month) => String(month).padStart(2, "0")).join(", ")}/${year}` };
}

// "Kỳ tính thuế" on the tax forms.
export function payrollTaxFormPeriod({ view, year, quarter, months }: Pick<ReturnType<typeof payrollTaxPeriod>, "view" | "year" | "quarter" | "months">) {
  return view === "year" ? `Năm ${year}` : view === "quarter" ? `Quý ${quarter} năm ${year}` : `Tháng ${months.join(", ")} năm ${year}`;
}

const plain = (value: string | null | undefined) => (value ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-tax")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(manage)
@RequireTwoFactorStepUp("payroll")
export class PayrollTaxController {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService, private readonly audit: AuditService) {}

  @Get()
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  async list(@CurrentUser() user: AuthenticatedUser, @Query() query: PayrollTaxQueryDto) {
    const { fullTaxCodes, ...report } = await this.report(user, query);
    if (fullTaxCodes) await this.record(user, "payroll_tax.view", report);
    return report;
  }

  @Get("export")
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  async export(@CurrentUser() user: AuthenticatedUser, @Query() query: PayrollTaxQueryDto) {
    const report = await this.report(user, query);
    const text = (key: string, header: string, width?: number) => ({ key, header, width });
    const before = [text("code", "Mã nhân sự"), text("name", "Họ và tên", 26), text("taxCode", "Mã số thuế", 18), text("position", "Đối tượng", 24),
      text("company", "Công ty", 32), text("contract", "Loại hợp đồng", 22), text("rate", "Thuế suất")];
    const relief = [text("dependents", "Số người phụ thuộc"), text("perDependent", "Mức miễn giảm"), text("self", "Bản thân"), text("insurance", "Bảo hiểm")];
    const columns = report.view === "year"
      ? [...before, text("authorized", "Ủy quyền quyết toán thuế"), text("taxable", "Tổng thu nhập chịu thuế"), ...relief, text("deduction", "Tổng giảm trừ"), text("assessable", "Tổng thu nhập tính thuế"),
        text("due", "Thuế TNCN phải nộp"), text("tax", "Thuế TNCN đã khấu trừ"), text("remaining", "Thuế TNCN còn phải nộp"), text("overpaid", "Thuế TNCN đã nộp thừa")]
      : [...before, text("gross", "Tổng thu nhập"), text("taxable", "Thu nhập chịu thuế"), text("nonTaxable", "Không chịu thuế"), ...relief, text("deduction", "Tổng giảm trừ"),
        text("assessable", "Thu nhập tính thuế"), text("tax", "Thuế TNCN")];
    const at = (key: string) => columns.findIndex((column) => column.key === key) + 1;
    const labels = new Set(["code", "name", "taxCode", "position", "company", "contract", "authorized"]);
    const rows = report.rows.map((row) => Object.fromEntries(columns.map(({ key }) => {
      const value = (row as Record<string, string | null | undefined>)[key] ?? null;
      return [key, value === null || labels.has(key) ? value : Number(value)];
    })));
    const body = await writeWorkbook([{ title: "Thuế TNCN", columns, rows, headerGroups: [
      ...(report.view === "year" ? [] : [{ title: "Thu nhập", first: at("gross"), last: at("nonTaxable") }]),
      { title: "Giảm trừ", first: at("dependents"), last: at("insurance") }
    ] }]);
    await this.record(user, "payroll_tax.export", report);
    const name = report.view === "year" ? report.year : report.view === "quarter" ? `quy-${report.quarter}-${report.year}` : `thang-${report.months.join("-")}-${report.year}`;
    return new StreamableFile(body, { type: XLSX_MIME_TYPE, disposition: `attachment; filename="thue-tncn-${name}.xlsx"` });
  }

  @Get("form")
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  async form(@CurrentUser() user: AuthenticatedUser, @Query() query: PayrollTaxQueryDto) {
    // The form covers everyone in the company, whatever the page is searching for.
    const report = await this.report(user, { ...query, q: undefined });
    const company = report.companies.find(({ id }) => id === report.companyId)?.name ?? "";
    const annual = report.view === "year";
    const body = await writePayrollTaxForm({ annual, rows: report.rows, company, period: payrollTaxFormPeriod(report),
      taxCode: report.companyId && report.companyId === report.rootCompanyId ? await this.companyTaxCode() : "",
      signedOn: new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date()) });
    await this.record(user, "payroll_tax.form", report);
    const suffix = plain(company).toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "");
    return new StreamableFile(body, { type: XLSX_MIME_TYPE, disposition: `attachment; filename="${annual ? "QTT" : "KK"}-TNCN${suffix && `-${suffix}`}.xlsx"` });
  }

  // The settings hold one company, so its number only belongs to the root company.
  private async companyTaxCode() {
    const setting = await this.prisma.adminSetting.findUnique({ where: { key: "company-info" }, select: { payload: true } });
    const items = (setting?.payload as { identityInfo?: { id: string; value: string }[] } | null)?.identityInfo;
    const value = Array.isArray(items) ? items.find(({ id }) => id === "tax-code")?.value?.trim() ?? "" : "";
    return value === sampleTaxCode ? "" : value;
  }

  private record(user: AuthenticatedUser, action: string, report: { view: string; label: string; companyId: string; rows: unknown[] }) {
    return this.prisma.auditLog.create({ data: { ...this.audit.contextFields(), actorId: user.account?.employeeId, actorAccountId: user.account?.id,
      action, entityType: "PayrollTax", entityId: "list", afterValue: { period: report.label, companyId: report.companyId, count: report.rows.length } } });
  }

  private async report(user: AuthenticatedUser, query: PayrollTaxQueryDto) {
    const period = payrollTaxPeriod(query);
    const scope = await this.scopes.resolve(user, [manage]);
    const [first, last] = [period.keys[0], period.keys.at(-1)!];
    const end = new Date(`${last}-01T00:00:00Z`);
    end.setUTCMonth(end.getUTCMonth() + 1);
    // Like 1Office: only locked payrolls that go to the summary payroll of the company.
    const cycleWhere = { deletedAt: null, status: { in: ["locked", "reviewing", "approved", "published"] },
      periodStart: { gte: new Date(`${first}-01T00:00:00Z`), lt: end } } satisfies Prisma.PayrollCycleWhereInput;
    const [cycles, departments] = await Promise.all([
      this.prisma.payrollCycle.findMany({ where: cycleWhere, select: { id: true, periodStart: true, periodEnd: true, configuration: true,
        items: { where: { currency: "VND", ...this.scopes.viaEmployee(scope) }, select: { employeeId: true, calculationCipher: true, importedDataCipher: true } } } }),
      this.prisma.department.findMany({ select: { id: true, name: true, parentId: true, permissionStructure: true, archivedAt: true }, orderBy: { name: "asc" } })
    ]);
    const companies = departments.filter((row) => row.permissionStructure === "company" && !row.archivedAt).map(({ id, name, parentId }) => ({ id, name, parentId }));
    const rootCompanyId = (companies.find(({ parentId }) => !parentId) ?? companies[0])?.id ?? "";
    const companyId = query.company ?? rootCompanyId;
    if (companyId && !companies.some(({ id }) => id === companyId)) throw new BadRequestException("Công ty không có trong sơ đồ tổ chức.");

    const sources = cycles.map((cycle) => ({ ...cycle, month: cycle.periodStart.toISOString().slice(0, 7) }))
      .filter(({ month, configuration }) => period.keys.includes(month) && linksPayrollSummary(configuration));
    const ids = [...new Set(sources.flatMap(({ items }) => items.map(({ employeeId }) => employeeId)))];
    const [employees, relatives, sensitive] = await Promise.all([
      this.prisma.employee.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, fullName: true, taxCode: true, taxCodeLast4: true, departmentId: true,
        position: { select: { name: true } },
        contracts: { where: { status: { in: ["active", "superseded", "terminated"] }, startDate: { lt: end } }, orderBy: { startDate: "desc" }, take: 1,
          select: { type: true, contractType: { select: { name: true } } } } } }),
      this.prisma.employeeRelative.findMany({ where: { employeeId: { in: ids }, isDependent: true }, select: { employeeId: true, dependentFrom: true, dependentTo: true } }),
      this.sensitiveEmployees(user, ids)
    ]);

    const typeNames = await legacyContractTypeNames(this.prisma, employees.flatMap(({ contracts }) => contracts));

    const entries = new Map<string, PayrollTaxEntry[]>();
    for (const { items, month, periodStart, periodEnd } of sources) for (const item of items) {
      const own = entries.get(item.employeeId) ?? [];
      own.push({ month, dependents: relatives.filter((row) => row.employeeId === item.employeeId && (!row.dependentFrom || row.dependentFrom <= periodEnd) && (!row.dependentTo || row.dependentTo >= periodStart)).length,
        values: { ...openPayrollImportData(this.pii, item.importedDataCipher), ...openPayrollCalculation(this.pii, item.calculationCipher)?.totals } });
      entries.set(item.employeeId, own);
    }

    const directory = new Map(departments.map((row) => [row.id, row]));
    const term = plain(query.q?.trim());
    const rows = employees.flatMap((employee) => {
      const company = companyOf(employee.departmentId, directory);
      if (companyId && company?.id !== companyId) return [];
      if (term && !plain(`${employee.code} ${employee.fullName}`).includes(term)) return [];
      const contract = employee.contracts[0];
      return [{ id: employee.id, code: employee.code, name: employee.fullName,
        taxCode: !employee.taxCode ? null : sensitive.has(employee.id) ? this.pii.decrypt(employee.taxCode, taxCodeField) : this.pii.mask(employee.taxCodeLast4),
        position: employee.position?.name ?? null, company: company?.name ?? null, contract: contract ? contract.contractType?.name ?? typeNames.get(contract.type) ?? contract.type : null,
        // Always "Có" on 1Office too: the profile has no field for it.
        authorized: "Có", ...payrollTaxFigures(period.view, entries.get(employee.id)!) }];
    }).sort((a, b) => a.code.localeCompare(b.code, "vi", { numeric: true }));
    const { view, year, quarter, months, label } = period;
    return { view, year, quarter, months, label, companyId, rootCompanyId, companies: companies.map(({ id, name }) => ({ id, name })), rows,
      fullTaxCodes: employees.some((employee) => employee.taxCode && sensitive.has(employee.id)) };
  }

  private async sensitiveEmployees(user: AuthenticatedUser, ids: string[]) {
    if (!user.account || !(await this.scopes.grantsFor(user.account.id, SENSITIVE_VIEW_PERMISSIONS)).length) return new Set<string>();
    const scope = await this.scopes.resolve(user, SENSITIVE_VIEW_PERMISSIONS);
    const rows = await this.prisma.employee.findMany({ where: { AND: [{ id: { in: ids } }, this.scopes.employeeWhere(scope)] }, select: { id: true } });
    return new Set(rows.map(({ id }) => id));
  }
}
