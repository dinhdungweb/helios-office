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
export const dependentCountKey = "NUMBER_DEPENDENT";

export const payrollSystems = [
  { value: "SALARY_TYPE_CB", label: "Lương cơ bản" },
  { value: "SALARY_TYPE_HQ", label: "Mức lương hiệu quả công việc" },
  { value: "SALARY_TYPE_LD", label: "Lương lưu động" },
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
  { value: dependentCountKey, label: "Số người phụ thuộc" },
  { value: pieceworkAmountKey, label: "Tổng tiền sản phẩm" }
];

// 1Office lists these as system values, but each payroll writes its own formula for them. "Thuế TNCN" and "Báo cáo" read the columns by keyword.
export const payrollTaxKeywords = [
  { value: "GROSS_INCOME", label: "Tổng thu nhập" },
  { value: "TAXABLE_INCOME", label: "Thu nhập chịu thuế" },
  { value: "NON_TAXABLE_INCOME", label: "Thu nhập không chịu thuế" },
  { value: "NUMBER_RELATION", label: "Số người phụ thuộc" },
  { value: "DEDUCT_INSURANCE", label: "Khấu trừ BHXH, BHYT, BHTN" },
  { value: "DEDUCT_TOTAL", label: "Tổng giảm trừ" },
  { value: "ASSESSABLE_INCOME", label: "Thu nhập tính thuế" },
  { value: "RATE_TAX", label: "Thuế suất" },
  { value: "PIT", label: "Thuế thu nhập cá nhân" },
  { value: "SALARY_6", label: "Lương ngày công" },
  { value: "SALARY_4", label: "Lương kinh doanh" },
  { value: "SALARY_ALLOW", label: "Lương phụ cấp" }
];

const profileKeys = ["SALARY_TYPE_CB", "SALARY_TYPE_HQ", "SALARY_TYPE_LD", "INSURANCE_SALARY", dependentCountKey];
export const payrollProfileSystems = payrollSystems.filter(({ value }) => profileKeys.includes(value));
export const payrollTimesheetSystems = payrollSystems.filter(({ value }) => value !== pieceworkAmountKey && !profileKeys.includes(value));
export const payrollPersonKeywords = [
  { value: "PERSONNEL_CODE", label: "Mã nhân sự" }, { value: "PERSONNEL_NAME", label: "Tên nhân sự" }, { value: "JOB_TITLE", label: "Chức vụ" }
];

const isPersonKeyword = (value?: string) => payrollPersonKeywords.some((row) => row.value === value);
export const payrollSystemLabel = (value?: string) => [...payrollPersonKeywords, ...payrollSystems].find((row) => row.value === value)?.label;
// Keywords inside SA_* belong to another payroll.
const withoutOtherPayrolls = (text: string) => text.replace(/\bSA_(?:SUM|AVG|MIN|MAX|COUNT|VALUE)\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, " ");

// System values a template needs: its system columns plus the keywords its formulas read directly. Mirrors the API.
export function payrollSystemInputs(columns: { key: string; source: string; value?: string; aggregateFormula?: string }[]) {
  const own = new Set(columns.map(({ key }) => key.trim().toUpperCase()));
  const names = columns.flatMap(({ source, value, aggregateFormula }) =>
    withoutOtherPayrolls(`${source === "formula" ? value ?? "" : ""} ${aggregateFormula ?? ""}`.replace(/"(?:[^"]|"")*"/g, " ").toUpperCase()).match(/[A-Z][A-Z0-9_]*/g) ?? []);
  return [...new Set([
    ...columns.flatMap(({ source, value }) => source === "system" && value && !isPersonKeyword(value) ? [value] : []),
    ...names.filter((name) => !own.has(name) && payrollSystems.some(({ value }) => value === name))
  ])];
}

export const payrollSources = [
  { value: "system", label: "Hệ thống" },
  { value: "formula", label: "Công thức" },
  { value: "constant", label: "Hằng số" },
  { value: "import", label: "Nhập tay" }
] as const;

export const payrollAggregates = [
  { value: "sum", label: "Tổng các giá trị hàng" },
  { value: "min", label: "Giá trị nhỏ nhất của các hàng" },
  { value: "max", label: "Giá trị lớn nhất của các hàng" },
  { value: "last", label: "Giá trị của hàng cuối cùng" },
  { value: "average", label: "Giá trị trung bình của các hàng" }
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
  showInSummary?: boolean;
  summaryAggregate?: "sum" | "min" | "max" | "average";
  description?: string;
};

export type PayrollTemplateDefaults = {
  keyword: string; source: "manual" | "attendance"; attendanceTemplateId?:string|null; departmentIds: string[]; positionIds: string[];
  managerIds: string[]; followerIds: string[]; showPayslip: boolean; description: string;
  payrollMethod?: "day_work" | "piecework";
  linkSummary?: boolean;
  autoCreate?: { mode: "none" | "last_day" | "day"; day?: number; month: "current" | "previous" };
  viewerRules?: PayrollViewerRule[];
};
export type PayrollViewerSubject = { type: "employee" | "department" | "position" | "jobTitle" | "permissionGroup"; id: string };
export type PayrollViewerRule = { subjects: PayrollViewerSubject[]; scope: "all" | "company" | "branch" | "department" };
export type PayrollTemplateOptions = {
  attendanceTemplates?:{id:string;name:string}[];
  departments: { id: string; name: string; parentId?: string | null }[]; positions: { id: string; name: string }[];
  people: { id: string; code: string; fullName: string }[];
  payrolls?: { keyword: string; name: string }[];
  jobTitles?: { id: string; name: string }[]; permissionGroups?: { id: string; name: string }[];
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
  deletedAt?: string | null;
  updatedAt: string;
  configuration?: PayrollTemplateDefaults | null;
  createdBy?: string | null;
  departmentNames?: string[]; positionNames?: string[]; managerNames?: string[]; followerNames?: string[];
};

export type PayrollActivityEntry = { id: string; type: string; createdAt: string; actor: string | null;
  version?: number | null; keyword?: string | null; rows?: number | null; active?: boolean | null };

export type PayrollTemplateDetail = PayrollTemplateSummary & {
  versions: { number: number; createdAt: string }[];
  activity?: PayrollActivityEntry[];
  snapshot: { number: number; name: string; columns: PayrollColumn[]; configuration?: PayrollTemplateDefaults | null };
  people?: PayrollTemplateOptions["people"];
  departments?: PayrollTemplateOptions["departments"];
  attendanceTemplates?:PayrollTemplateOptions["attendanceTemplates"];
  positions?: PayrollTemplateOptions["positions"];
  jobTitles?: PayrollTemplateOptions["jobTitles"]; permissionGroups?: PayrollTemplateOptions["permissionGroups"];
};

export type PayrollDatasetSummary = { id: string; keyword: string; name: string };
export type PayrollDataset = PayrollDatasetSummary & { columns: string[]; rows: string[][] };

export type PayrollTemplateConfiguration = { name: string; columns: PayrollColumn[]; configuration?: PayrollTemplateDefaults };
