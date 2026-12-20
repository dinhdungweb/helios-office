import type { ContractCatalogKind } from "./contract-catalogs";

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
