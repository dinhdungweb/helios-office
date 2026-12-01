export const welfareMethods = {
  payroll: "Tính vào lương",
  one_time: "Một lần",
  monthly: "Theo tháng",
  workday: "Theo ngày công"
} as const;

export function welfareMethodLabel(value: string | null) {
  if (!value) return "—";
  return Object.hasOwn(welfareMethods, value) ? welfareMethods[value as keyof typeof welfareMethods] : value;
}

type WelfareLine = { benefitName: string; amount: number | null; paymentMethod: string | null };

export type EmployeeWelfare = {
  permissions: { canAssign: boolean; canViewAmount: boolean; canSetAmount: boolean };
  benefits: { id: string; name: string; amount: number | null }[];
  packages: { id: string; name: string; startDate: string | null; endDate: string | null; items: (WelfareLine & { benefitId: string })[] }[];
  entries: (WelfareLine & { id: string; effectiveDate: string; packageName: string | null })[];
};

export type EmployeeWelfareResult = { ok: true; data: EmployeeWelfare } | { ok: false; error: string };
