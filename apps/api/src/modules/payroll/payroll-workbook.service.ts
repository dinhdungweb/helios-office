import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { normalizeHeader } from "../../common/import-export/spreadsheet";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { sealPayrollImport } from "./payroll-money";
import type { ConfirmPayrollWorkbookDto, PayrollWorkbookDto } from "./payroll-workbook.dto";
import { parsePayrollWorkbook } from "./payroll-workbook";

const permissions = ["permission.payroll.manage"];

function checksum(file: Buffer, input: PayrollWorkbookDto) {
  const { name, month, kind, headerRow, firstRow, lastRow, codeColumn, nameColumn, amountColumn, grossColumn, keyword } = input;
  const settings = [name.trim(), month, kind, headerRow, firstRow, lastRow, codeColumn, nameColumn, amountColumn, grossColumn];
  if (keyword) settings.push(keyword);
  return createHash("sha256").update(JSON.stringify(settings)).update(file).digest("hex");
}

@Injectable()
export class PayrollWorkbookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService,
    private readonly audit: AuditService
  ) {}

  async history(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, permissions);
    const access = this.scopes.viaEmployee(scope);
    const cycles = await this.prisma.payrollCycle.findMany({
      where: {
        deletedAt: null,
        importFingerprint: { not: null },
        ...(scope.level === "company" ? {} : { members: { some: access, every: access }, items: { every: access } })
      },
      select: { id: true, name: true, createdAt: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100
    });
    const events = await this.prisma.auditLog.findMany({
      where: { action: "payroll_cycle.create", entityType: "PayrollCycle", entityId: { in: cycles.map(({ id }) => id) } },
      select: { entityId: true, createdAt: true, afterValue: true, actorAccount: { select: { displayName: true } } }
    });
    const records = new Map(events.map((event) => [event.entityId, event]));
    return cycles.map((cycle) => {
      const record = records.get(cycle.id);
      const data = record?.afterValue as { employeeCount?: number } | null;
      return { ...cycle, finishedAt: record?.createdAt ?? cycle.createdAt, employees: data?.employeeCount ?? null, actor: record?.actorAccount?.displayName ?? null };
    });
  }

  async preview(user: AuthenticatedUser, input: PayrollWorkbookDto, file: Buffer) {
    if (!input.name.trim()) throw new BadRequestException("Nhập tên bảng lương.");
    const scope = await this.scopes.resolve(user, permissions);
    const parsed = await parsePayrollWorkbook(file, input);
    const { rows, issues } = await this.resolveRows(this.prisma, parsed, scope);
    return {
      checksum: checksum(file, input),
      employees: rows.length,
      errorCount: issues.length,
      issues: issues.slice(0, 50),
      preview: rows.slice(0, 8).map(({ row, employee, net }) => ({ row, code: employee.code, name: employee.fullName, net })),
      total: rows.reduce((sum, { net }) => sum.plus(net), new Prisma.Decimal(0)).toFixed()
    };
  }

  async commit(user: AuthenticatedUser, input: ConfirmPayrollWorkbookDto, file: Buffer) {
    const name = input.name.trim();
    if (!name) throw new BadRequestException("Nhập tên bảng lương.");
    if (input.checksum !== checksum(file, input)) throw new ConflictException("Tệp hoặc cấu hình đã thay đổi. Hãy xem trước lại.");
    const fingerprint = createHash("sha256").update(user.account!.id).update(input.checksum).digest("hex");
    const cached = await this.prisma.payrollCycle.findUnique({ where: { importFingerprint: fingerprint }, select: { id: true } });
    if (cached) return cached;
    const scope = await this.scopes.resolve(user, permissions);
    const parsed = await parsePayrollWorkbook(file, input);
    const [year, month] = input.month.split("-").map(Number);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const { rows, issues } = await this.resolveRows(tx, parsed, scope);
        if (issues.length || !rows.length) throw new BadRequestException("Tệp còn lỗi. Hãy xem trước và sửa các hàng được báo.");
        const departments = [...new Set(rows.map(({ employee }) => employee.department.name))].sort((a, b) => a.localeCompare(b, "vi"));
        const positions = [...new Set(rows.flatMap(({ employee }) => employee.position ? [employee.position.name] : []))].sort((a, b) => a.localeCompare(b, "vi"));
        const cycle = await tx.payrollCycle.create({
          data: {
            name,
            periodStart: new Date(Date.UTC(year, month - 1, 1)),
            periodEnd: new Date(Date.UTC(year, month, 0)),
            importedKind: input.kind,
            importedKeyword: input.keyword,
            importedColumns: parsed.columns,
            importFingerprint: fingerprint,
            application: { departments, positions, restricted: scope.level !== "company" },
            members: { createMany: { data: rows.map(({ employee }) => ({ employeeId: employee.id })) } },
            items: { createMany: { data: rows.map(({ employee, gross, net, data }) => ({
              employeeId: employee.id,
              payload: {},
              ...sealPayrollImport(this.pii, { gross, net }, data)
            })) } }
          },
          select: { id: true }
        });
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId: user.account?.employeeId, actorAccountId: user.account?.id,
            action: "payroll_cycle.create", entityType: "PayrollCycle", entityId: cycle.id,
            afterValue: { source: "excel", month: input.month, kind: input.kind, employeeCount: rows.length }
          }
        });
        return cycle;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const duplicate = await this.prisma.payrollCycle.findUnique({ where: { importFingerprint: fingerprint }, select: { id: true } });
        if (duplicate) return duplicate;
      }
      throw error;
    }
  }

  private async resolveRows(db: Prisma.TransactionClient, parsed: Awaited<ReturnType<typeof parsePayrollWorkbook>>, scope: ResolvedScope) {
    const employees = await db.employee.findMany({
      where: { AND: [this.scopes.employeeWhere(scope), { code: { in: parsed.rows.map(({ code }) => code), mode: "insensitive" } }] },
      select: { id: true, code: true, fullName: true, department: { select: { name: true } }, position: { select: { name: true } } }
    });
    const byCode = new Map<string, typeof employees[number] | null>();
    for (const employee of employees) {
      const code = employee.code.toUpperCase();
      byCode.set(code, byCode.has(code) ? null : employee);
    }
    const issues = [...parsed.issues];
    const rows = parsed.rows.flatMap((input) => {
      const employee = byCode.get(input.code);
      if (!employee) {
        issues.push({ row: input.row, message: "Mã nhân sự không xác định hoặc nằm ngoài phạm vi quản lý." });
        return [];
      }
      if (normalizeHeader(employee.fullName) !== normalizeHeader(input.name)) {
        issues.push({ row: input.row, message: "Họ tên trong tệp chưa khớp với mã nhân sự." });
        return [];
      }
      return [{ ...input, employee }];
    });
    return { rows, issues: issues.sort((left, right) => left.row - right.row) };
  }
}
