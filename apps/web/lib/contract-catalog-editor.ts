import type { ContractCatalogInput, ContractCatalogItem, ContractCatalogKind } from "./contract-catalogs";

export const catalogTitles = { allowance: "Loại phụ cấp", salary: "Hình thức lương" };
export const catalogStatus = { active: "Hoạt động", archived: "Không hoạt động" };
export const catalogUnits = { day: "Ngày", month: "Tháng", year: "Năm" };
const vnd = new Intl.NumberFormat("en-US");

export type CatalogDraft = {
  key: number;
  code: string;
  name: string;
  amount: string;
  taxable: boolean | null;
  unit: ContractCatalogItem["unit"];
};

export const catalogMoney = (value: number | string) => vnd.format(Number(value));
export function catalogPay(item: ContractCatalogItem) {
  const amount = item.amount === null ? "--" : catalogMoney(item.amount);
  return item.kind === "allowance" && item.unit ? amount + " / " + catalogUnits[item.unit] : amount;
}

export const catalogTax = (value: boolean | null) => value == null ? "--" : value ? "Có" : "Không";

const normalize = (value: string) => value.trim().toLocaleLowerCase("vi").normalize("NFD")
  .replace(/\p{M}/gu, "").replace(/đ/g, "d");

export function filterCatalog(items: ContractCatalogItem[], query: string) {
  const search = normalize(query);
  if (!search) return items;
  return items.filter(item => normalize(item.name).includes(search) ||
    (item.kind === "salary" && normalize(item.code).includes(search)));
}

export function catalogDraft(key: number, source?: ContractCatalogItem, duplicate = false): CatalogDraft {
  // Trial's Nhân bản opens the same blank row as Tạo mới, for both catalogs.
  if (duplicate) return catalogDraft(key);
  return {
    key, code: source?.code ?? "", name: source?.name ?? "",
    amount: source?.amount == null ? "" : String(source.amount),
    taxable: source?.taxable ?? null, unit: source?.unit ?? null
  };
}

export function catalogInputs(kind: ContractCatalogKind, rows: CatalogDraft[], editing = false) {
  const inputs: ContractCatalogInput[] = [];
  const errors: string[] = [];
  const invalid: Record<number, Partial<Record<"name" | "code" | "amount", string>>> = {};
  for (const [index, row] of rows.entries()) {
    const code = row.code.trim();
    const name = row.name.trim();
    const messages: typeof invalid[number] = {};
    if (kind === "salary" && !code) messages.code = "Mã hình thức lương chưa nhập";
    else if (kind === "salary" && !/^[a-z0-9][a-z0-9_.-]{0,49}$/i.test(code)) {
      messages.code = "Mã hình thức lương gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.";
    }
    if (!name) messages.name = (kind === "salary" ? "Tên hình thức lương" : "Tên phụ cấp") + " chưa nhập";
    if (!row.amount && kind === "allowance") messages.amount = "Số tiền chưa nhập";
    if (row.amount && !/^\d{1,12}$/.test(row.amount)) messages.amount = "Số tiền phải là số nguyên không âm, tối đa 12 chữ số.";
    invalid[row.key] = messages;
    for (const message of Object.values(messages)) {
      errors.push((rows.length > 1 ? "Dòng " + (index + 1) + " – " : "") + message);
    }
    const amount = row.amount ? Number(row.amount) : null;
    const existing = editing && index === 0;
    inputs.push(kind === "salary" ? { name, code, amount } : {
      name, amount, taxable: existing ? row.taxable : row.taxable ?? false,
      unit: existing ? row.unit : row.unit ?? "month"
    });
  }
  return { errors, invalid, inputs: errors.length ? [] : inputs };
}
