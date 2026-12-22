import type { CellValue } from "../../common/import-export/import-export.types";

export type ContractPay = {
  cells: Record<string, number>;
  effectiveFrom: Date;
  lines: { name: string; amount: number }[];
};

const amount = new Intl.NumberFormat("en-US");

// Trial exports both a multiline "Lương vị trí" and a numeric column with the same title.
// The latter includes all salary components, independently of the roster's gross/P1 columns.
export function exportPay(pay: ContractPay): Record<string, CellValue> {
  const { cells, lines, effectiveFrom } = pay;
  const detail = (prefix: string) => {
    if (!lines.length) return null;
    const date = effectiveFrom.toISOString().slice(0, 10).split("-").reverse().join("/");
    return ["Từ ngày " + date, ...lines.map(l => prefix + l.name + " : " + amount.format(l.amount) + "đ")].join("\n");
  };
  const values: Record<string, CellValue> = {
    salaryText: detail(""), salaryRows: detail(" - "),
    salaryAmount: cells.salary ?? (lines.length ? 0 : null),
    allowanceAmount: cells.allowance ?? (lines.length ? 0 : null),
    insuranceAmount: cells.insurance ?? null,
    payTotal: cells.total ? amount.format(cells.total) : 0
  };
  for (const [key, value] of Object.entries(cells)) if (key.startsWith("component:")) values[key] = value;
  return values;
}
