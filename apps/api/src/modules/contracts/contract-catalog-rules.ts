import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { previousAllowanceKey, salaryComponentKey } from "../attendance/attendance-template-finance";
import { isGrossSalary } from "../employee-fields/position-salary";
import { componentCode } from "../salary-profiles/salary-profiles.service";
import type { CatalogItemInput, CatalogKind, CatalogUnit, CatalogUpdate } from "./contract-catalogs.dto";

export const catalogAmount = { table: "ContractComponentSettings", column: "amount" };
export const catalogHistory = { table: "ContractCatalogImport", column: "payload" };
export const catalogSelect = {
  id: true, kind: true, code: true, name: true, taxable: true, status: true, updatedAt: true,
  contractSettings: { select: { amount: true, unit: true, taxSpecified: true } },
  _count: { select: { lines: true, roleLines: true } }
} satisfies Prisma.SalaryComponentSelect;
export type CatalogRow = Prisma.SalaryComponentGetPayload<{ select: typeof catalogSelect }>;

type Component = { code: string; kind: string; name: string };
export type CatalogData = {
  code: string; name: string; kind: CatalogKind; status: "active" | "archived";
  amount: number | null; taxable: boolean | null; unit: CatalogUnit | null;
};

export function usesComponent(row: CatalogRow) {
  return row._count.lines > 0 || row._count.roleLines > 0;
}

export function showCatalogRow(row: CatalogRow, pii: PiiCipherService) {
  const { id, code, name, kind, status, updatedAt, contractSettings: settings } = row;
  return {
    id, code, name, kind: kind as CatalogKind, status, updatedAt, used: usesComponent(row),
    amount: settings?.amount == null ? null : pii.decryptAmount(settings.amount, catalogAmount),
    taxable: kind !== "allowance" || settings?.taxSpecified === false ? null : row.taxable,
    unit: (settings?.unit ?? null) as CatalogUnit | null
  };
}

export function componentSettings(row: CatalogData, pii: PiiCipherService) {
  return {
    amount: row.amount === null ? null : pii.encryptAmount(row.amount, catalogAmount),
    unit: row.unit, taxSpecified: row.taxable !== null
  };
}

const clean = (value: string) => value.normalize("NFC").trim().replace(/\s+/gu, " ");
const key = (value: string) => clean(value).toLocaleLowerCase("vi-VN");

// These codes are also keys in monthly attendance and payroll formulas.
// A normalized alias must never silently add an amount to a different item.
function formulaKeys(item: Component) {
  const alias = previousAllowanceKey(item);
  return alias ? [salaryComponentKey(item), alias] : [salaryComponentKey(item)];
}

export class CatalogIndex {
  private readonly codes = new Set<string>();
  private readonly formulas = new Set<string>();
  private readonly allowances = new Set<string>();

  constructor(existing: Component[]) {
    for (const row of existing) this.reserve(row);
  }

  private reserve(row: Component) {
    this.codes.add(key(row.code));
    for (const value of formulaKeys(row)) this.formulas.add(value);
    if (row.kind === "allowance") this.allowances.add(key(row.name));
  }

  private taken(row: Component) {
    return this.codes.has(key(row.code)) || formulaKeys(row).some(value => this.formulas.has(value));
  }

  // A single index covers existing items and accepted rows of the current batch.
  prepare(kind: CatalogKind, input: CatalogItemInput | CatalogUpdate, previous?: ReturnType<typeof showCatalogRow>): CatalogData {
    const name = clean(input.name ?? previous?.name ?? "");
    if (!name || name.length > 200 || name.includes("\0")) throw new BadRequestException("Kiểm tra tên, tối đa 200 ký tự.");
    const status = input.status ?? previous?.status ?? "active";
    const amount = input.amount === undefined ? previous?.amount ?? null : input.amount;
    if (amount !== null && (!Number.isSafeInteger(amount) || amount < 0 || amount > 999_999_999_999)) {
      throw new BadRequestException("Số tiền phải là số nguyên không âm, tối đa 12 chữ số.");
    }
    const unit = input.unit === undefined ? previous?.unit ?? null : input.unit;
    const taxable = input.taxable === undefined ? previous?.taxable ?? null : input.taxable;
    let code = clean(input.code ?? previous?.code ?? "");
    if (kind === "allowance") {
      // Older components may not have a configured amount. A status-only
      // change must not invent an amount or force an edit of the record.
      if (amount === null && (!previous || input.name !== undefined || input.amount !== undefined)) {
        throw new BadRequestException("Vui lòng nhập số tiền phụ cấp.");
      }
      if (this.allowances.has(key(name)) && (!previous || key(name) !== key(previous.name))) {
        throw new ConflictException("Tên phụ cấp đã tồn tại.");
      }
      const base = componentCode(name);
      code = previous?.code ?? base;
      if (!previous) {
        for (let i = 2; this.taken({ kind, name, code }); i++) code = base + "_" + i;
      }
    } else {
      if (unit !== null || taxable !== null) throw new BadRequestException("Chỉ áp dụng đơn vị và thuế cho phụ cấp.");
      if (!/^[a-z0-9][a-z0-9_.-]{0,49}$/i.test(code)) {
        throw new BadRequestException("Mã hình thức lương gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.");
      }
      if (!previous || previous.code !== code) {
        if (previous && (previous.used || isGrossSalary(previous))) {
          throw new ConflictException("Không thể thay đổi mã hình thức lương đã sử dụng.");
        }
        if (this.taken({ kind, name, code })) throw new ConflictException("Mã hình thức lương đã tồn tại.");
      }
    }
    const row = { name, code, kind, amount, unit, taxable, status };
    this.reserve(row);
    return row;
  }
}
