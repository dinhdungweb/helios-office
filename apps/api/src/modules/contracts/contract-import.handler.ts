import { ConflictException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { ImportHandler, RowValidation, SheetRow, TransferContext } from "../../common/import-export/import-export.types";
import { dateCell, textCell } from "../../common/import-export/spreadsheet";
import { PrismaService } from "../../common/prisma/prisma.service";
import { rangesOverlap, suggestEndDate } from "./contract-rules";
import { contractTransferAccess, lockContractEmployees } from "./contract-transfer-access";
import { CONTRACT_MANAGE_KEYS, ContractsService } from "./contracts.service";

type ContractImportRow = {
  employeeCode: string;
  contractTypeCode: string;
  code?: string;
  startDate: string;
  endDate?: string;
  signedDate?: string;
  note?: string;
};

type ResolvedRow = { employeeId: string; contractTypeId: string; endDate?: string };
type ValidatedRow = ContractImportRow & { resolved: ResolvedRow };
type ImportIssue = NonNullable<RowValidation<ContractImportRow>["errors"]>[number];
type ParsedRow = { row: number; data: ContractImportRow };
type DateRange = { start: string; end: string | null };

function uniqueByCode<T extends { code: string }>(items: T[]) {
  const map = new Map<string, T | null>();
  for (const item of items) {
    const code = item.code.toLowerCase();
    map.set(code, map.has(code) ? null : item);
  }
  return map;
}

function readRow({ row, values }: SheetRow): RowValidation<ContractImportRow> {
  const errors: ImportIssue[] = [];
  const text = (key: string, limit: number, required = false) => {
    const value = textCell(values[key] ?? null);
    if (!value && required) errors.push({ column: key, message: "Không được để trống." });
    if (value && value.length > limit) errors.push({ column: key, message: `Tối đa ${limit} ký tự.` });
    return value ?? undefined;
  };
  const date = (key: string, required = false) => {
    const value = dateCell(values[key] ?? null);
    const normalized = value instanceof Date && Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : undefined;
    if (!normalized && (value !== null || required)) errors.push({ column: key, message: "Nhập ngày hợp lệ, dạng dd/mm/yyyy hoặc yyyy-mm-dd." });
    return normalized;
  };
  const employeeCode = text("employeeCode", 100, true);
  const contractTypeCode = text("contractTypeCode", 100, true);
  const code = text("code", 60);
  if (code && code.length < 2) errors.push({ column: "code", message: "Mã cần ít nhất 2 ký tự." });
  const startDate = date("startDate", true);
  const endDate = date("endDate");
  const signedDate = date("signedDate");
  const note = text("note", 5_000);
  return errors.length || !employeeCode || !contractTypeCode || !startDate
    ? { row, errors }
    : { row, data: { employeeCode, contractTypeCode, code, startDate, endDate, signedDate, note } };
}

@Injectable()
export class ContractImportHandler implements ImportHandler<ValidatedRow>, OnModuleInit {
  readonly type = "contracts";
  readonly title = "Hợp đồng lao động";
  readonly permissionKeys = CONTRACT_MANAGE_KEYS;
  readonly columns = [
    { key: "employeeCode", header: "Mã nhân sự", required: true, aliases: ["Mã NS"], example: "HL-001" },
    { key: "contractTypeCode", header: "Mã loại hợp đồng", required: true, aliases: ["Mã loại HĐ"], example: "HDLD-12T" },
    { key: "code", header: "Mã hợp đồng", aliases: ["Mã HĐ"], example: "Để trống để hệ thống tự cấp mã" },
    { key: "startDate", header: "Hiệu lực từ ngày", required: true, aliases: ["Ngày bắt đầu"], example: "01/01/2027" },
    { key: "endDate", header: "Đến ngày", aliases: ["Ngày kết thúc"], example: "Để trống để tính theo loại hợp đồng" },
    { key: "signedDate", header: "Ngày ký", example: "31/12/2026" },
    { key: "note", header: "Ghi chú", example: "Không bắt buộc" }
  ];

  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly registry: ImportExportRegistry,
    private readonly contracts: ContractsService
  ) {}

  onModuleInit() {
    this.registry.registerImport(this);
  }

  async validate(rows: SheetRow[], context: TransferContext) {
    const { employeeWhere } = await contractTransferAccess(this.prisma, this.scopes, context, this.permissionKeys);
    const parsed = rows.map(readRow);
    const validSyntax = parsed.flatMap(({ row, data }) => data ? [{ row, data }] : []);
    const checked = await this.checkRows(this.prisma, validSyntax, employeeWhere);
    return parsed.map((item) => {
      const validation = checked.get(item.row);
      if (item.data && validation?.resolved) return { row: item.row, data: { ...item.data, resolved: validation.resolved } };
      return { row: item.row, errors: validation?.errors ?? item.errors };
    });
  }

  async commit(rows: Array<{ row: number; data: ValidatedRow }>, context: TransferContext) {
    const { employeeWhere, actor } = await contractTransferAccess(this.prisma, this.scopes, context, this.permissionKeys);
    return this.prisma.$transaction(async (tx) => {
      const employees = await this.findEmployees(tx, rows, employeeWhere);
      const lockedIds = employees.map(({ id }) => id);
      await lockContractEmployees(tx, lockedIds);
      const checked = await this.checkRows(tx, rows, { AND: [employeeWhere, { id: { in: lockedIds } }] });
      // Create supplied codes first so generated codes cannot claim a later row's explicit number.
      const ordered = [...rows].sort((a, b) => Number(Boolean(b.data.code)) - Number(Boolean(a.data.code)));
      for (const { row, data } of ordered) {
        const validation = checked.get(row);
        if (!validation?.resolved || validation.errors.length) {
          throw new ConflictException(`Dòng ${row}: ${validation?.errors[0]?.message ?? "Dữ liệu đã thay đổi. Vui lòng kiểm tra lại file."}`);
        }
        const { employeeId, contractTypeId, endDate } = validation.resolved;
        if (employeeId !== data.resolved.employeeId || contractTypeId !== data.resolved.contractTypeId || endDate !== data.resolved.endDate) {
          throw new ConflictException(`Dòng ${row}: Nhân sự hoặc loại hợp đồng đã thay đổi. Vui lòng kiểm tra lại file.`);
        }
        await this.contracts.insertImported(tx, {
          employeeId, contractTypeId, endDate,
          code: data.code, startDate: data.startDate, signedDate: data.signedDate, note: data.note
        }, actor);
      }
      return { created: rows.length };
    }, { timeout: 120_000 });
  }

  private findEmployees(tx: Prisma.TransactionClient, rows: ParsedRow[], scope: Prisma.EmployeeWhereInput) {
    const codes = [...new Set(rows.map(({ data }) => data.employeeCode.toLowerCase()))];
    return tx.employee.findMany({
      where: { AND: [scope, { code: { in: codes, mode: "insensitive" } }] },
      select: { id: true, code: true }
    });
  }

  private async checkRows(tx: Prisma.TransactionClient, rows: ParsedRow[], scope: Prisma.EmployeeWhereInput) {
    const employeeOptions = await this.findEmployees(tx, rows, scope);
    const employees = uniqueByCode(employeeOptions);
    const typeCodes = [...new Set(rows.map(({ data }) => data.contractTypeCode.toLowerCase()))];
    const codes = [...new Set(rows.flatMap(({ data }) => data.code ? [data.code.toLowerCase()] : []))];
    const [typeOptions, existingRanges, existingCodes] = await Promise.all([
      tx.contractType.findMany({ where: { code: { in: typeCodes, mode: "insensitive" } }, select: { id: true, code: true, status: true, durationMonths: true } }),
      tx.contract.findMany({
        where: { employeeId: { in: employeeOptions.map(({ id }) => id) }, status: "active" },
        select: { employeeId: true, startDate: true, endDate: true }
      }),
      tx.contract.findMany({ where: { code: { in: codes, mode: "insensitive" } }, select: { code: true } })
    ]);
    const types = uniqueByCode(typeOptions);
    const takenCodes = new Set(existingCodes.map(({ code }) => code?.toLowerCase()));
    const ranges = new Map<string, DateRange[]>();
    for (const existing of existingRanges) {
      const items = ranges.get(existing.employeeId) ?? [];
      items.push({ start: existing.startDate.toISOString().slice(0, 10), end: existing.endDate?.toISOString().slice(0, 10) ?? null });
      ranges.set(existing.employeeId, items);
    }

    const checked = new Map<number, { errors: ImportIssue[]; resolved?: ResolvedRow }>();
    for (const { row, data } of rows) {
      const errors: ImportIssue[] = [];
      const employee = employees.get(data.employeeCode.toLowerCase());
      const type = types.get(data.contractTypeCode.toLowerCase());
      const code = data.code?.toLowerCase();
      if (!employee) errors.push({ column: "employeeCode", message: "Mã nhân sự không hợp lệ hoặc ngoài phạm vi quản lý." });
      if (!type || type.status !== "active") errors.push({ column: "contractTypeCode", message: "Mã loại hợp đồng không hợp lệ hoặc đã ngừng dùng." });
      if (code && takenCodes.has(code)) errors.push({ column: "code", message: "Mã hợp đồng đã được dùng hoặc bị trùng trong file." });
      const end = data.endDate ?? suggestEndDate(data.startDate, type?.durationMonths);
      if (end && end < data.startDate) errors.push({ column: "endDate", message: "Ngày kết thúc phải từ ngày bắt đầu trở đi." });
      const range = { start: data.startDate, end };
      const occupied = employee ? ranges.get(employee.id) ?? [] : [];
      if (employee && occupied.some((existing) => rangesOverlap(existing, range))) {
        errors.push({ column: "startDate", message: "Thời hạn chồng với hợp đồng đang có hoặc một dòng hợp lệ khác trong file." });
      }
      if (errors.length || !employee || !type) {
        checked.set(row, { errors });
        continue;
      }
      if (code) takenCodes.add(code);
      occupied.push(range);
      ranges.set(employee.id, occupied);
      checked.set(row, { errors, resolved: { employeeId: employee.id, contractTypeId: type.id, endDate: end ?? undefined } });
    }
    return checked;
  }
}
