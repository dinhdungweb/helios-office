import { BadRequestException, Body, ConflictException, Controller, Get, Header, NotFoundException, Post, Query, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { Allow, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { Public } from "../auth/public.decorator";
import { PayrollIntegrationGuard } from "./payroll-integration.guard";
import { PayrollCycleCalculationService } from "./payroll-cycle-calculation.service";
import { columnDisplay, type CycleConfiguration } from "./payroll-cycle-configuration";
import type { PayrollFieldImportRow } from "./payroll-cycle-field-import";
import { openPayrollCalculation, openPayrollImportData, payrollAmounts } from "./payroll-money";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

const finalized = ["approved", "published"] as const;
const defaultFields = { STT: "STT", ID: "ID", PERSONNEL_CODE: "Mã nhân sự", DEPARTMENT_TITLE: "Phòng ban", POSITION_TITLE: "Vị trí", JOB_NAME: "Chức danh" };
const permittedField = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const decimal = /^-?\d{1,18}(?:\.\d{1,10})?$/;
const summarySelect = { id: true, name: true, configurationKeyword: true, importedKeyword: true, periodStart: true, status: true } as const;

class MonthQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) month?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1900) @Max(2200) year?: number;
}

class DetailQuery extends MonthQuery {
  @IsOptional() @IsUUID() id?: string;
  @IsOptional() @IsString() @MaxLength(120) alias?: string;
  @IsOptional() @IsString() @MaxLength(4096) columns?: string;
}

class ImportInput extends MonthQuery {
  @IsString() @MaxLength(120) alias!: string;
  @Allow() data!: unknown;
}

function monthWhere({ month, year }: MonthQuery): Prisma.DateTimeFilter {
  const startYear = year ?? Number(new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }).format(new Date()));
  return { gte: new Date(Date.UTC(startYear, (month ?? 1) - 1, 1)), lt: new Date(Date.UTC(startYear, month ?? 12, 1)) };
}

function inputRows(data: unknown): PayrollFieldImportRow[] {
  if (typeof data === "string") {
    try { data = JSON.parse(data) as unknown; } catch { throw new BadRequestException("data cần là mảng JSON hợp lệ."); }
  }
  if (!Array.isArray(data) || data.length < 1 || data.length > 1000) throw new BadRequestException("Nhập từ 1 đến 1.000 dòng dữ liệu.");
  const codes = new Set<string>();
  return data.map((item, index) => {
    const line = index + 1;
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new BadRequestException(`Dòng ${line} phải là đối tượng JSON.`);
    const { PERSONNEL_CODE, ...fields } = item as Record<string, unknown>;
    const code = typeof PERSONNEL_CODE === "string" ? PERSONNEL_CODE.trim().toUpperCase() : "";
    if (!code || code.length > 80 || codes.has(code)) throw new BadRequestException(`Dòng ${line} thiếu mã hoặc trùng mã nhân sự.`);
    codes.add(code);
    const entries = Object.entries(fields);
    if (!entries.length || entries.length > 32) throw new BadRequestException(`Dòng ${line} phải có từ 1 đến 32 cột.`);
    return { line, code, values: entries.map(([field, input]) => {
      if (!permittedField.test(field) || (typeof input !== "string" && typeof input !== "number")) throw new BadRequestException(`Cột không hợp lệ tại dòng ${line}.`);
      const value = String(input).trim();
      if (!value || value.length > 500) throw new BadRequestException(`Kiểm tra độ dài giá trị tại dòng ${line}.`);
      return { field, split: "all", write: "overwrite", value, numeric: decimal.test(value) ? value : null, employeeVisible: false };
    }) };
  });
}

@ApiTags("payroll")
@Controller("payroll-api")
@Public()
@UseGuards(PayrollIntegrationGuard)
export class PayrollIntegrationController {
  constructor(private readonly prisma: PrismaService, private readonly calculation: PayrollCycleCalculationService,
    private readonly pii: PiiCipherService, private readonly audit: AuditService) {}

  @Get("payrolls")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async list(@CurrentUser() user: AuthenticatedUser, @Query() query: MonthQuery) {
    const cycles = await this.prisma.payrollCycle.findMany({ where: { deletedAt: null, periodStart: monthWhere(query) },
      select: summarySelect, orderBy: [{ periodStart: "desc" }, { id: "asc" }], take: 1000 });
    const ready = cycles.filter(({ status }) => status === "approved" || status === "published").map(({ id }) => id);
    const amounts = ready.length ? await this.prisma.payrollItem.findMany({ where: { payrollCycleId: { in: ready } },
      select: { payrollCycleId: true, currency: true, amountsCipher: true, netAmount: true }, take: 50_001 }) : [];
    if (amounts.length > 50_000) throw new ConflictException("Chọn một tháng để giới hạn dữ liệu trả về.");
    const totals = new Map<string, Map<string, Prisma.Decimal>>();
    for (const item of amounts) {
      const byCurrency = totals.get(item.payrollCycleId) ?? new Map<string, Prisma.Decimal>();
      byCurrency.set(item.currency, (byCurrency.get(item.currency) ?? new Prisma.Decimal(0)).plus(payrollAmounts(this.pii, item).net));
      totals.set(item.payrollCycleId, byCurrency);
    }
    const rows = cycles.map((cycle) => ({ id: cycle.id, name: cycle.name, alias: cycle.configurationKeyword ?? cycle.importedKeyword,
      year: cycle.periodStart.getUTCFullYear(), month: cycle.periodStart.getUTCMonth() + 1,
      status: Number(cycle.status === "approved" || cycle.status === "published"), total_salary: totals.get(cycle.id)?.get("VND")?.toFixed() ?? null }));
    await this.record(user, "list", "list", rows.length);
    return { error: false, message: `Số lượng bảng lương ${rows.length}`, rows };
  }

  @Post("payrolls")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  listPost(@CurrentUser() user: AuthenticatedUser, @Body() query: MonthQuery) { return this.list(user, query); }

  @Get("list")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async detail(@CurrentUser() user: AuthenticatedUser, @Query() query: DetailQuery) {
    const id = await this.findCycle(query, [...finalized]);
    return this.prisma.$transaction(async (tx) => {
      const cycle = await tx.payrollCycle.findFirst({ where: { id, deletedAt: null, status: { in: [...finalized] } },
        select: { id: true, configuration: true, importedColumns: true, pinnedTemplate: { select: { columns: true } } } });
      if (!cycle) throw new NotFoundException("Không tìm thấy bảng lương đã duyệt hoặc công bố.");
      const cols = columnDisplay([...(cycle.pinnedTemplate?.columns ?? []) as unknown as PayrollPreviewColumnDto[],
        ...(cycle.importedColumns ?? []) as unknown as PayrollPreviewColumnDto[]], cycle.configuration as CycleConfiguration | null);
      const available = new Map([...cols.map(({ key: identifier, label }) => [identifier, label] as const), ["THUC_LINH", "Thực lĩnh"], ["TONG_THUNHAP", "Tổng thu nhập"]]);
      const selected = query.columns ? [...new Set(query.columns.split(",").map((value) => value.trim()).filter(Boolean))] : [...available.keys()];
      if (selected.some((field) => !available.has(field) && !Object.hasOwn(defaultFields, field))) throw new BadRequestException("Có từ khóa cột không tồn tại trên kỳ lương.");
      const visible = selected.filter((field) => available.has(field) && !Object.hasOwn(defaultFields, field));
      const header = { ...defaultFields, ...Object.fromEntries(visible.map((field) => [field, available.get(field)])) };
      const items = await tx.payrollItem.findMany({ where: { payrollCycleId: id }, orderBy: [{ employee: { code: "asc" } }, { id: "asc" }],
        select: { id: true, amountsCipher: true, grossAmount: true, netAmount: true, calculationCipher: true, importedDataCipher: true,
          employee: { select: { code: true, department: { select: { name: true } }, position: { select: { name: true } }, jobTitle: { select: { name: true } } } } }, take: 5001 });
      if (items.length > 5000) throw new ConflictException("Kỳ vượt quá 5.000 dòng xuất qua API.");
      const rows = items.map(({ employee, ...item }, index) => {
        const { gross, net } = payrollAmounts(this.pii, item);
        const values = { ...openPayrollImportData(this.pii, item.importedDataCipher), ...openPayrollCalculation(this.pii, item.calculationCipher)?.totals,
          THUC_LINH: net.toFixed(), TONG_THUNHAP: gross?.toFixed() ?? null } as Record<string, string | null>;
        return { STT: index + 1, ID: item.id, PERSONNEL_CODE: employee.code, DEPARTMENT_TITLE: employee.department.name,
          POSITION_TITLE: employee.position?.name ?? null, JOB_NAME: employee.jobTitle?.name ?? null,
          ...Object.fromEntries(visible.map((field) => [field, values[field] ?? null])) };
      });
      await this.record(user, "read", id, rows.length, tx);
      return { error: false, message: `Số lượng bản ghi ${rows.length}`, header, rows };
    });
  }

  @Post("list")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  detailPost(@CurrentUser() user: AuthenticatedUser, @Body() query: DetailQuery) { return this.detail(user, query); }

  @Post()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async import(@CurrentUser() user: AuthenticatedUser, @Body() input: ImportInput) {
    const id = await this.findCycle(input);
    const result = await this.calculation.importFields(user, id, inputRows(input.data));
    return { error: false, message: "Đã cập nhật bảng lương.", ...result };
  }

  private async findCycle(input: DetailQuery, statuses?: (typeof finalized)[number][]) {
    const alias = input.alias?.trim();
    if (!input.id && (!alias || !input.month || !input.year)) throw new BadRequestException("Cần ID hoặc đủ từ khóa, tháng và năm của kỳ.");
    const rows = await this.prisma.payrollCycle.findMany({ where: { deletedAt: null, ...(statuses && { status: { in: statuses } }),
      ...(input.id ? { id: input.id } : { periodStart: monthWhere(input), OR: [
        { configurationKeyword: { equals: alias, mode: "insensitive" } },
        { configurationKeyword: null, importedKeyword: { equals: alias, mode: "insensitive" } }
      ] }) }, select: { id: true }, take: 2 });
    if (!rows.length) throw new NotFoundException("Không tìm thấy kỳ lương phù hợp.");
    if (rows.length > 1) throw new ConflictException("Từ khóa khớp nhiều kỳ lương. Dùng một từ khóa duy nhất.");
    return rows[0].id;
  }

  private record(user: AuthenticatedUser, action: "list" | "read", id: string, count: number, tx: Pick<Prisma.TransactionClient, "auditLog"> = this.prisma) {
    return tx.auditLog.create({ data: { ...this.audit.contextFields(), actorAccountId: user.account?.id, actorId: user.account?.employeeId,
      action: `payroll_api.${action}`, entityType: "PayrollCycle", entityId: id, afterValue: { count } } });
  }
}
