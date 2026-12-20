import type { ContractCatalogKind } from "./contract-catalogs";
import type { GradeMapping } from "./salary-grade-mapping";

export const catalogSections = { allowance: "allowance-types", salary: "salary-methods" } as const;
export function catalogBase(kind: ContractCatalogKind) {
  return "/admin/settings/" + catalogSections[kind];
}

export const catalogImportFields = {
  allowance: [
    ["name", "Tên phụ cấp"], ["amount", "Số tiền"], ["taxable", "Chịu thuế"],
    ["unit", "Đơn vị"], ["status", "Trạng thái"]
  ],
  salary: [
    ["code", "Mã hình thức lương"], ["name", "Tên hình thức lương"],
    ["amount", "Số tiền"], ["status", "Trạng thái"]
  ]
} as const;
export const requiredCatalogFields = {
  allowance: new Set(["name", "amount"]),
  salary: new Set(["code", "name"])
};

// Only keep the field/column pairs from a completed import. Never persist
// workbook contents, row limits or filenames in display preferences.
export function catalogMapping(kind: ContractCatalogKind, value: unknown): GradeMapping[] {
  if (!Array.isArray(value) || value.length > catalogImportFields[kind].length) return [];
  const rows: GradeMapping[] = [];
  for (const entry of value) {
    if (!entry || typeof entry.field !== "string" || typeof entry.column !== "string" ||
      !catalogImportFields[kind].some(([field]) => entry.field === field) ||
      !/^(?:[AB]?[A-Z]|C[AB])$/.test(entry.column) ||
      rows.some(row => row.field === entry.field || row.column === entry.column)) return [];
    rows.push({ key: rows.length, field: entry.field, column: entry.column });
  }
  return [...requiredCatalogFields[kind]].every(name => rows.some(row => row.field === name)) ? rows : [];
}

export type CatalogHistoryEntry = {
  id: string; fileName: string; createdBy: string; createdAt: string; finishedAt: string;
  total: number; imported: number; skipped: number; failed: number;
};
export type CatalogHistoryDetail = CatalogHistoryEntry & {
  fields?: string[];
  rows: { row: number; values: string[]; messages: string[]; status: "success" | "error" | "skipped" }[];
};

export type CatalogImportSummary = Pick<CatalogHistoryEntry, "id" | "imported" | "failed" | "skipped">;

export function catalogResultFields(kind: ContractCatalogKind, fields?: string[]) {
  const choices = catalogImportFields[kind];
  return fields?.length
    ? fields.map(key => choices.find(([value]) => value === key) ?? [key, key] as const)
    : choices;
}

export function catalogImportMessage({ imported, failed, skipped }: CatalogImportSummary) {
  const details = [failed && failed + " lỗi", skipped && skipped + " bỏ qua"].filter(Boolean);
  const summary = imported ? "Đã import thành công " + imported + " bản ghi" : "Không có bản ghi nào được import";
  return details.length ? summary + " (" + details.join(", ") + ")" : summary;
}
