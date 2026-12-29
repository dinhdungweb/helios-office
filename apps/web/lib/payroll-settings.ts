export const payrollSettingsPath = "/apps/payroll/settings";
export const payrollProductsPath = "/apps/payroll/products";

export type PayrollCodePolicy = { pattern: string; next: number; allowManual: boolean };
export type PayrollGeneralOptions = {
  unlockDays: number | null;
  payslipMonths: number | null;
  showPayslipSegments: boolean;
  allowDraftPayslip: boolean;
  useApprovalWorkflow: boolean;
  payslipFeedbackDays: number | null;
  includeSecondaryEmployees: boolean;
  templateCode: PayrollCodePolicy;
  productCode: PayrollCodePolicy;
};

export type PayrollGeneralSettings = PayrollGeneralOptions & {
  entries: {
    id: string;
    createdAt: string;
    beforeValue: Partial<PayrollGeneralOptions>;
    afterValue: Partial<PayrollGeneralOptions>;
    actorAccount: { displayName: string } | null;
  }[];
};

export type Payslip = { id: string; name: string; status: string; periodStart: string; periodEnd: string; currency: string; net: string };
type PayslipValue = { key: string; label: string; value: string | null };
export type PayslipDetail = Payslip & { gross: string | null; values: PayslipValue[]; segments: PayslipValue[][] };

export const payrollLockOperators = ["<", "<=", "=", "<>", ">=", ">"] as const;
export type PayrollLockCondition = { key: string; op: (typeof payrollLockOperators)[number]; value: string };
export type PayrollLockRule = {
  id: string; name: string; templateIds: string[]; mode: "block" | "warning"; groups: { conditions: PayrollLockCondition[] }[];
};
export type PayrollLockRulesScreen = {
  rules: PayrollLockRule[];
  templates: { id: string; name: string; columns: { key: string; label: string }[] }[];
};

export type PayrollProductType = { id: string; name: string; active: boolean; createdAt: string; createdBy: string };
export type ProductRate = { typeId: string; weekday: string; weekend: string; holiday: string };
export type ProductAudience = { employeeIds: string[]; departmentIds: string[]; positionIds: string[] };
export type PayrollProductInput = { code?: string; name: string; unit: string; variant?: string; description?: string; active: boolean; rates: ProductRate[]; audience?: ProductAudience };
export type PayrollProduct = Omit<PayrollProductInput, "code" | "variant" | "description" | "audience"> & {
  id: string; code: string; variant: string | null; description: string | null; createdAt: string; updatedAt: string; createdBy: string; photoId?: string | null; audience: ProductAudience | null;
};
export type PayrollProductsScreen = { items: PayrollProduct[]; types: Pick<PayrollProductType, "id" | "name" | "active">[]; allowManualCode: boolean;
  audienceOptions: Record<keyof ProductAudience, { id: string; code: string; name: string }[]>; };
export type PayrollIntegrationStatus = { active: boolean; createdAt: string | null };
export type PayslipFeedback = { canWrite: boolean; expiresAt: string | null; messages: { id: string; createdAt: string; fromHr: boolean; body: string }[] };
export type PayrollSecondaryAssignmentInput = { employeeId: string; departmentId: string; startsOn: string; endsOn?: string };
type PayrollSecondaryPerson = { id: string; fullName: string; code: string };
type PayrollSecondaryDepartment = { id: string; name: string };
export type PayrollSecondaryScreen = { items: { id: string; startsOn: string; endsOn: string | null;
  employee: PayrollSecondaryPerson; department: PayrollSecondaryDepartment }[]; people: PayrollSecondaryPerson[]; departments: PayrollSecondaryDepartment[] };

export const payrollRateColumns = [{ key: "weekday", label: "Giá ngày thường" }, { key: "weekend", label: "Giá ngày nghỉ tuần" },
  { key: "holiday", label: "Giá ngày nghỉ lễ" }] as const;

// Prices are exact decimal strings, so only the integer part is grouped, as on Trial (1,000).
export const groupPrice = (value: string) => value.replace(/^\d+/, (digits) => digits.replace(/\B(?=(\d{3})+$)/g, ","));
