export const payrollTemplatePath = "/apps/payroll/templates";

export function canManagePayroll(account: {
  accountStatus: string;
  adminRole: string;
  effectivePermissionKeys: string[];
} | null | undefined) {
  return account?.accountStatus === "active" &&
    (account.adminRole === "system_admin" || account.effectivePermissionKeys.includes("permission.payroll.manage"));
}

export const pieceworkAmountKey = "PIECEWORK_AMOUNT";

export const payrollSystems = [
  { value: "SALARY_TYPE_CB", label: "Lương cơ bản" },
  { value: "SALARY_TYPE_HQ", label: "Mức lương hiệu quả công việc" },
  { value: "NUMBER_WORKDAY", label: "Công chuẩn" },
  { value: "CAL_WORKDAY", label: "Công làm việc" },
  { value: "WORKDAY_ON", label: "Số ngày đi làm" },
  { value: "CAL_HOUR_OVERTIME_SHIFTDAY", label: "Giờ làm thêm ngày thường" },
  { value: "CAL_HOUR_OVERTIME_LEAVEDAY", label: "Giờ làm thêm ngày nghỉ" },
  { value: "CAL_HOUR_OVERTIME_HOLIDAY", label: "Giờ làm thêm ngày lễ" },
  { value: "CONG_PCXANG", label: "Ngày công tính hỗ trợ xăng xe" },
  { value: "OVERTIME_MINUTES", label: "Phút làm thêm" },
  { value: "PAID_LEAVE_UNITS", label: "Công nghỉ có lương" },
  { value: "INSURANCE_SALARY", label: "Lương đóng bảo hiểm" },
  { value: pieceworkAmountKey, label: "Tiền sản lượng" }
];

export const payrollSources = [
  { value: "system", label: "Hệ thống" },
  { value: "formula", label: "Công thức" },
  { value: "constant", label: "Hằng số" },
  { value: "import", label: "Nhập tay" }
] as const;

export const payrollAggregates = [
  { value: "sum", label: "Tổng" },
  { value: "min", label: "Nhỏ nhất" },
  { value: "max", label: "Lớn nhất" },
  { value: "last", label: "Dòng cuối" }
] as const;

export type PayrollColumn = {
  key: string;
  label: string;
  source: typeof payrollSources[number]["value"];
  value?: string;
  aggregate: typeof payrollAggregates[number]["value"];
  aggregateFormula?: string;
  inputType?: "number" | "text";
  showOnPayslip: boolean;
};

export type PayrollValues = Record<string, string>;
export type PayrollSegment = { systemValues: PayrollValues; importedValues: PayrollValues; formulaOverrides?: PayrollValues; from?: string; to?: string };
export type PayrollPreviewInput = { columns: PayrollColumn[]; segments: PayrollSegment[] };
export type PayrollPreview = {
  columns: Omit<PayrollColumn, "value">[];
  segments: PayrollValues[];
  totals: PayrollValues;
};

export type PayrollTemplateSummary = {
  id: string;
  code: string;
  name: string;
  currentVersion: number;
  archivedAt: string | null;
  updatedAt: string;
};

export type PayrollTemplateDetail = PayrollTemplateSummary & {
  versions: { number: number; createdAt: string }[];
  snapshot: { number: number; name: string; columns: PayrollColumn[] };
};

export type PayrollTemplateConfiguration = { name: string; columns: PayrollColumn[] };
