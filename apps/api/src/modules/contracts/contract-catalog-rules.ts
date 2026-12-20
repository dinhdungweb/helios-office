import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { isSalaryKey, previousAllowanceKey, salaryComponentKey } from "../attendance/attendance-template-finance";
import { isGrossSalary } from "../employee-fields/position-salary";
import type { CatalogItemInput, CatalogKind, CatalogUnit, CatalogUpdate } from "./contract-catalogs.dto";

export const catalogAmount = { table: "ContractComponentSettings", column: "amount" };
export const catalogHistory = { table: "ContractCatalogImport", column: "payload" };
export const catalogSelect = {
  id: true, kind: true, code: true, name: true, taxable: true, status: true, updatedAt: true,
  catalogNumber: true,
  contractSettings: { select: { amount: true, unit: true, taxSpecified: true, displayCode: true } },
  _count: { select: { lines: true, roleLines: true } }
} satisfies Prisma.SalaryComponentSelect;
export type CatalogRow = Prisma.SalaryComponentGetPayload<{ select: typeof catalogSelect }>;

type Component = { code: string; kind: string; name: string };

// "Phụ cấp ăn trưa" → "phu_cap_an_trua".
export function componentCode(name: string) {
  const code = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return /^[a-z]/.test(code) ? code : `item_${code || "x"}`;
}

// Assigned by the SalaryComponent seed migration. A custom component with a
// similar name, a null creator or a numeric code is not a system entry.
const systemSalaryIds = new Set(["salcomp-basic", "salcomp-hourly", "salcomp-daily"]);
export function isSystemSalary(item: { id: string; kind: string }) {
  return item.kind === "salary" && systemSalaryIds.has(item.id);
}

export function assertRemovable(row: { id: string; kind: string; code: string; _count: CatalogRow["_count"] }) {
  if (isSystemSalary(row)) throw new ConflictException("Không thể xóa hình thức lương hệ thống.");
  if (isGrossSalary(row) || row._count.lines || row._count.roleLines) {
    throw new ConflictException("Khoản đã được sử dụng. Có thể chuyển sang Không hoạt động thay vì xóa.");
  }
}

export async function lockComponentCatalog(tx: Prisma.TransactionClient) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('contracts.catalogs'))::text`;
}

export type CatalogData = {
  displayCode?: string;
  code: string; name: string; kind: CatalogKind; status: "active" | "archived";
  amount: number | null; taxable: boolean | null; unit: CatalogUnit | null;
};

export function usesComponent(row: CatalogRow) {
  return row._count.lines > 0 || row._count.roleLines > 0;
}

export function showCatalogRow(row: CatalogRow, pii: PiiCipherService) {
  const { id, code, name, kind, status, updatedAt, contractSettings: settings } = row;
  return {
    id, catalogNumber: row.catalogNumber, code: settings?.displayCode ?? code, name,
    kind: kind as CatalogKind, status, updatedAt, used: usesComponent(row), system: isSystemSalary(row),
    amount: settings?.amount == null ? null : pii.decryptAmount(settings.amount, catalogAmount),
    taxable: kind !== "allowance" || settings?.taxSpecified === false ? null : row.taxable,
    unit: (settings?.unit ?? null) as CatalogUnit | null
  };
}

export function componentSettings(row: CatalogData, pii: PiiCipherService) {
  return {
    displayCode: row.displayCode ?? null,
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
  private readonly nextSuffix = new Map<string, number>();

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

  static async load(tx: Prisma.TransactionClient, exceptId?: string) {
    return new CatalogIndex(await tx.salaryComponent.findMany({
      where: exceptId ? { id: { not: exceptId } } : undefined, select: { code: true, name: true, kind: true }
    }));
  }

  // PY-05 and both contract catalogs share a namespace, even for archived
  // items. Preserve the old generated-code path when no code is supplied.
  identity(kind: string, input: { name?: string; code?: string }, previous?: Component & { id: string; used: boolean }, contract = false) {
    const name = input.name === undefined ? previous?.name ?? "" : clean(input.name);
    if (!name || name.length > 200 || name.includes("\0")) throw new BadRequestException("Kiểm tra tên, tối đa 200 ký tự.");
    if (!contract && kind === "allowance" && this.allowances.has(key(name)) &&
        (previous?.kind !== kind || key(name) !== key(previous.name))) {
      throw new ConflictException("Tên phụ cấp đã tồn tại.");
    }
    const auto = !previous && input.code == null;
    const base = auto ? componentCode(name) : clean(input.code ?? previous?.code ?? "");
    let code = base;
    const changed = !previous || previous.kind !== kind || previous.code !== code;
    if (previous && isSystemSalary(previous) && (changed || name !== previous.name)) {
      throw new ConflictException("Không thể sửa mã hoặc tên hình thức lương hệ thống.");
    }
    if (changed) {
      if (previous && (previous.used || isGrossSalary(previous))) {
        throw new ConflictException("Không thể thay đổi mã hoặc loại thành phần lương đã sử dụng.");
      }
      if (!/^[a-z0-9][a-z0-9_.-]{0,49}$/i.test(code) || !isSalaryKey(salaryComponentKey({ code, kind }))) {
        throw new BadRequestException("Mã phải tạo được từ khóa tính lương hợp lệ và có tối đa 50 ký tự.");
      }
      if (this.taken({ kind, name, code })) {
        if (!auto && !contract) throw new ConflictException("Mã hoặc từ khóa tính lương đã tồn tại.");
        // The Excel / form code is a label. Never share a formula key, even
        // for equivalent punctuation, a reserved gross code or archived rows.
        const stem = base.slice(0, 40);
        let suffix = this.nextSuffix.get(key(stem)) ?? 2;
        do { code = stem + "_" + suffix++; } while (this.taken({ kind, name, code }));
        this.nextSuffix.set(key(stem), suffix);
      }
    }
    this.reserve({ code, name, kind });
    return { code, name };
  }

  // A single index covers existing items and accepted rows of the current batch.
  prepare(kind: CatalogKind, input: CatalogItemInput | CatalogUpdate,
    previous?: Omit<ReturnType<typeof showCatalogRow>, "catalogNumber">, storedCode = previous?.code): CatalogData {
    const status = input.status ?? previous?.status ?? "active";
    const amount = input.amount === undefined ? previous?.amount ?? null : input.amount;
    if (amount !== null && (!Number.isSafeInteger(amount) || amount < 0 || amount > 999_999_999_999)) {
      throw new BadRequestException("Số tiền phải là số nguyên không âm, tối đa 12 chữ số.");
    }
    const unit = input.unit === undefined ? previous?.unit ?? null : input.unit;
    const taxable = input.taxable === undefined ? previous?.taxable ?? null : input.taxable;
    if (kind === "allowance") {
      // Older components can be archived without assigning a default.
      if (amount === null && (!previous || input.name !== undefined || input.amount !== undefined)) {
        throw new BadRequestException("Vui lòng nhập số tiền phụ cấp.");
      }
    } else {
      if (unit !== null || taxable !== null) throw new BadRequestException("Chỉ áp dụng đơn vị và thuế cho phụ cấp.");
      if (!previous && !input.code) throw new BadRequestException("Vui lòng nhập mã hình thức lương.");
    }
    const visible = kind === "salary" ? clean(input.code ?? previous?.code ?? "") : undefined;
    const renamed = previous && visible !== undefined && visible !== previous.code;
    if (renamed && (previous.used || isGrossSalary({ kind, code: storedCode }) || previous.system)) {
      throw new ConflictException("Không thể thay đổi mã hình thức lương hệ thống hoặc đã sử dụng.");
    }
    // Keep the original key when editing a duplicate, even after the first
    // occurrence was deleted. PY-05 still calls identity in strict mode.
    const prior = previous && { ...previous, code: storedCode ?? previous.code };
    const identity = this.identity(kind, { name: input.name, code: previous && !renamed ? storedCode : visible }, prior, true);
    return { ...identity, ...(visible && visible !== identity.code ? { displayCode: visible } : {}),
      kind, amount, unit, taxable, status };
  }
}
