export type ContractCatalogKind = "salary" | "allowance";

export type ContractCatalogItem = {
  id: string;
  kind: ContractCatalogKind;
  code: string;
  name: string;
  amount: number | null;
  taxable: boolean | null;
  unit: "day" | "month" | "year" | null;
  status: "active" | "archived";
  updatedAt: string;
  used: boolean;
  system?: boolean;
};

export type ContractCatalogInput = Pick<ContractCatalogItem, "name">
  & Partial<Pick<ContractCatalogItem, "code" | "amount" | "taxable" | "unit" | "status">>;

export function catalogSelection(visible: ContractCatalogItem[], checked: string[]) {
  const selectedIds = new Set(checked);
  const selected = visible.filter(item => selectedIds.has(item.id));
  const removable = selected.filter(item => !item.system);
  return { selectedIds, removable, all: visible.length > 0 && selected.length === visible.length };
}

// Row zero is the only row that can update the source. Removing it and
// adding a new row must not reuse the original record's identity.
export function catalogEditTarget(source: ContractCatalogItem | undefined, duplicate: boolean | undefined, rows: { key: number }[]) {
  return !duplicate && rows[0]?.key === 0 ? source : undefined;
}
