// PY-07 (Phase 4 task 4): salary profiles as GET /employees/:id/salary-profiles returns them, shared
// by the server loader and the client panels. Amounts are whole VND.

export type SalaryComponentKind = "salary" | "allowance";

export type SalaryComponent = {
  id: string;
  code: string;
  name: string;
  kind: SalaryComponentKind;
  amount?: number | null;
  unit?: "day" | "month" | "year" | null;
  taxable: boolean;
  insurable: boolean;
  description: string | null;
  status: "active" | "archived";
  createdAt: string;
};

// Apply catalogue amounts on a new choice only. Reopening a saved profile or
// reselecting the same component must preserve its negotiated amount.
export function chooseSalaryComponent(
  line: { componentId: string; amount: string },
  componentId: string,
  components: Pick<SalaryComponent, "id" | "amount" | "status">[]
) {
  if (line.componentId === componentId) return { componentId, amount: line.amount };
  const amount = components.find(item => item.id === componentId && item.status === "active")?.amount;
  return { componentId, amount: amount == null ? (line.componentId ? "" : line.amount) : String(amount) };
}

export type SalaryLine = {
  gradeId?: string; gradeLevel?: number; gradeName?: string; gradeCode?: string; gradePositionId?: string;
  id: string; componentId: string; code: string; name: string; kind: SalaryComponentKind; amount: number };

export type SalaryProfile = {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  replaced: boolean;
  sourceType: "manual" | "contract" | "appendix" | "decision" | "migration";
  sourceId: string | null;
  note: string | null;
  createdAt: string;
  insuranceSalary: number | null;
  total: number;
  lines: SalaryLine[];
};

export type SalaryHistory = {
  permissions: { isSelf: boolean; canView: boolean; canManage: boolean };
  today: string;
  current: SalaryProfile | null;
  history: SalaryProfile[];
};

// One group of the editor: from a date, a few salary / allowance lines.
export type SalaryGroupInput = { effectiveFrom: string; note?: string; insuranceSalary?: number; lines: { componentId: string; amount: number; gradeId?: string; gradeLevel?: number }[] };

export const SALARY_KIND_LABEL: Record<SalaryComponentKind, string> = { salary: "Lương", allowance: "Phụ cấp" };

export const SALARY_SOURCE_LABEL: Record<SalaryProfile["sourceType"], string> = {
  manual: "Từ cập nhật hồ sơ",
  contract: "Từ hợp đồng lao động",
  appendix: "Từ phụ lục hợp đồng",
  decision: "Từ quyết định điều chỉnh lương",
  migration: "Chuyển từ hồ sơ cũ"
};

export function formatMoney(value: number | null | undefined) {
  return value === null || value === undefined ? "—" : new Intl.NumberFormat("vi-VN").format(value);
}

// "15.000.000" / "15,000,000" / "15000000 đ" → 15000000; null when not a whole number.
export function parseMoney(value: string) {
  const digits = value.replace(/[\s.,_]/g, "").replace(/(đ|vnd|vnđ)$/i, "");
  return /^\d{1,12}$/.test(digits) ? Number(digits) : null;
}

// AT-54: "Lương lưu động" (later AT-49 "Lương kiêm nhiệm") of an employee.
export type RoleSalaryKind = "mobile" | "concurrent";
export type RoleSalaryItem = {
  id: string;
  departmentId: string;
  departmentName: string;
  positionId: string | null;
  positionName: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  note: string | null;
  lines: { componentId: string; name: string; kind: SalaryComponentKind; amount: number }[];
};
export type RoleSalaryData = {
  permissions: { isSelf: boolean; canView: boolean; canManage: boolean };
  options: { departments: { id: string; name: string }[]; positions: { id: string; name: string }[]; components: { id: string; name: string; kind: SalaryComponentKind }[] };
  items: RoleSalaryItem[];
  /** AT-49: concurrent kind only — false when the employee holds no concurrent department. */
  hasConcurrentRole?: boolean;
};
export type RoleSalaryInput = {
  departmentId: string;
  positionId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  note: string | null;
  lines: { componentId: string; amount: number }[];
};
