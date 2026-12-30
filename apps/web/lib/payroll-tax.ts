export const payrollTaxPath = "/apps/payroll/tax";

export type PayrollTaxView = "month" | "quarter" | "year";
export type PayrollTaxRow = {
  id: string; code: string; name: string; taxCode: string | null; position: string | null; company: string | null; contract: string | null; authorized: string | null;
  rate: string | null; gross: string; taxable: string; nonTaxable: string; dependents: string; perDependent: string; self: string; insurance: string;
  deduction: string; assessable: string; tax: string; due?: string; remaining?: string; overpaid?: string;
};
export type PayrollTaxReport = {
  view: PayrollTaxView; year: string; quarter: number; months: number[]; label: string;
  companyId: string; companies: { id: string; name: string }[]; rows: PayrollTaxRow[];
};

export type PayrollTaxFilter = { view: PayrollTaxView; year: string; quarter: string; months: string[]; company: string; q: string };

const queryKeys = ["view", "year", "quarter", "months", "company", "q"] as const;

// Keeps only the filters this page knows, so nothing else in the address reaches the API.
export function payrollTaxQuery(params: Record<string, string | string[] | undefined>) {
  const query = new URLSearchParams();
  for (const key of queryKeys) {
    const value = params[key];
    // An empty company means every company; without it the API picks the root one.
    if (typeof value === "string" && (value || key === "company")) query.set(key, value.slice(0, 120));
  }
  return query.toString();
}

export function payrollTaxFilterQuery(filter: PayrollTaxFilter) {
  return payrollTaxQuery({ view: filter.view, year: filter.year, company: filter.company, q: filter.q.trim(),
    ...(filter.view === "quarter" && { quarter: filter.quarter }), ...(filter.view === "month" && { months: filter.months.join(",") }) });
}

// 1Office writes "--" for nothing and for zero.
export function payrollTaxAmount(value: string | null | undefined) {
  if (!value || !/[1-9]/.test(value)) return "--";
  const [whole, fraction] = value.split(".");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? `.${fraction}` : "");
}

type Column = { key: keyof PayrollTaxRow; label: string; text?: boolean };
const people: Column[] = [
  { key: "code", label: "Mã nhân sự", text: true }, { key: "name", label: "Họ và tên", text: true }, { key: "taxCode", label: "Mã số thuế", text: true },
  { key: "position", label: "Đối tượng", text: true }, { key: "company", label: "Công ty", text: true }, { key: "contract", label: "Loại hợp đồng", text: true },
  { key: "rate", label: "Thuế suất" }
];
const relief = { label: "Giảm trừ", columns: [
  { key: "dependents", label: "Số người phụ thuộc" }, { key: "perDependent", label: "Mức miễn giảm" }, { key: "self", label: "Bản thân" }, { key: "insurance", label: "Bảo hiểm" }
] satisfies Column[] };

// Single columns and groups of columns, in the order of 1Office.
export function payrollTaxColumns(view: PayrollTaxView): (Column | { label: string; columns: Column[] })[] {
  return view === "year" ? [...people, { key: "authorized", label: "Ủy quyền quyết toán thuế", text: true }, { key: "taxable", label: "Tổng thu nhập chịu thuế" }, relief,
    { key: "deduction", label: "Tổng giảm trừ" }, { key: "assessable", label: "Tổng thu nhập tính thuế" }, { key: "due", label: "Thuế TNCN phải nộp" },
    { key: "tax", label: "Thuế TNCN đã khấu trừ" }, { key: "remaining", label: "Thuế TNCN còn phải nộp" }, { key: "overpaid", label: "Thuế TNCN đã nộp thừa" }]
    : [...people, { label: "Thu nhập", columns: [{ key: "gross", label: "Tổng thu nhập" }, { key: "taxable", label: "Thu nhập chịu thuế" }, { key: "nonTaxable", label: "Không chịu thuế" }] }, relief,
      { key: "deduction", label: "Tổng giảm trừ" }, { key: "assessable", label: "Thu nhập tính thuế" }, { key: "tax", label: "Thuế TNCN" }];
}
