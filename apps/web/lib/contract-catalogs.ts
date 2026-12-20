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
};

export type ContractCatalogInput = Pick<ContractCatalogItem, "name">
  & Partial<Pick<ContractCatalogItem, "code" | "amount" | "taxable" | "unit" | "status">>;
