import type { CurrentSessionUser } from "@/lib/auth-user";
import { canManagePayroll } from "@/lib/payroll-template";
import type { PayrollColumn, PayrollSegment, PayrollValues } from "@/lib/payroll-template";

export const payrollCyclePath = "/apps/payroll/cycles";
export const payrollImportPath = "/apps/payroll/cycles/import";
export const payrollImportHistoryPath = "/apps/payroll/cycles/import/history";
export const payrollDetailTabs = [
  { name: "Bảng lương", value: "items" },
  { name: "Chi tiết công thức", value: "formula" },
  { name: "Tổng hợp lương", value: "summary" },
  { name: "Dashboard", value: "dashboard" },
  { name: "Đính kèm", value: "attachments" }
] as const;
export type PayrollCycleScopeOptions = {
  departments: { id: string; name: string }[];
  positions: { id: string; name: string }[];
};
export type PayrollCycleListUrl = typeof payrollCyclePath | `${typeof payrollCyclePath}?${string}`;
export type PayrollCycleApproval = { required: boolean; payslipNotice?: { dispatchedAt: string | null } | null; requestId: string | null; request: {
  status: string; code: string; needsAttention: boolean; workflowVersion: { version: number; workflow: { name: string } } | null;
} | null };

export function payrollCycleDetailUrl(list: PayrollCycleListUrl, id: string, tab?: string) {
  const query = new URLSearchParams(list.split("?")[1]);
  query.set("cycle", id);
  if (tab) query.set("tab", tab);
  return `${payrollCyclePath}?${query}` as const;
}

export function payrollCycleEditUrl(id: string, back: PayrollCycleListUrl) {
  return `${payrollCyclePath}/${encodeURIComponent(id)}/edit?${new URLSearchParams({ back })}` as const;
}

export function canViewPayrollCycles(account: CurrentSessionUser["account"] | undefined) {
  return canManagePayroll(account) || (account?.accountStatus === "active" && account.effectivePermissionKeys.includes("permission.payroll.view"));
}

export const payrollCycleStatusLabels = {
  draft: "Chưa chốt",
  reviewing: "Đang duyệt",
  approved: "Đã duyệt",
  published: "Đã công bố",
  locked: "Đã chốt"
};

export function formatPayrollAmount(value: string | null) {
  if (value === null) return "—";
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return fraction === undefined ? grouped : `${grouped},${fraction}`;
}

export type PayrollCycleSummaryRow = {
  id: string;
  label: string;
  currency: string;
  count: number;
  gross: string | null;
  net: string;
  values: PayrollValues;
  depth?: number;
  hasChildren?: boolean;
};

export type PayrollCycleItems = {
  importedColumns: { key: string; label: string }[];
  templateColumns: PayrollColumn[];
  calculationOutputs: { netKey: string; grossKey: string | null } | null;
  pendingMembers: { id: string; code: string; name: string; department: string; jobTitle?: string; canEdit: boolean }[];
  items: {
    id: string;
    employeeId: string;
    code: string;
    name: string;
    department: string;
    jobTitle?: string;
    canEdit: boolean;
    grossAmount: string | null;
    netAmount: string;
    currency: string;
    imported: Record<string, string | number | boolean | null>;
    fieldNotes?: PayrollFieldNote[];
    calculation: { totals: PayrollValues; segments: PayrollValues[]; inputs?: PayrollSegment[]; problems?: { key: string; message: string }[]; revision?: string } | null;
  }[];
  departments: { department: string; currency: string; count: number; gross: string | null; net: string }[];
  summaries: Record<"department" | "position" | "jobTitle" | "businessUnit" | "currency", PayrollCycleSummaryRow[]>;
};

export type PayrollFieldNote = { field: string; segment: number; text: string };

export type CycleCalculationInput = {
  employeeId: string; netKey: string; grossKey?: string; segments: PayrollSegment[];
};
export type CycleCalculationPreview = {
  revision: string | null; net: string; gross: string | null; segments: PayrollValues[]; totals: PayrollValues;
};

export type PayrollCycleHistory = {
  entries: { id: string; createdAt: string; action: string; actor: string | null; count: number | null }[];
  next: string | null;
};

export function payrollColumnLetter(index: number): string {
  return (index >= 26 ? payrollColumnLetter(Math.floor(index / 26) - 1) : "") + String.fromCharCode(65 + index % 26);
}

export const payrollIdentityColumns = [
  { label: "STT", key: "STT" }, { label: "Mã nhân viên", key: "PERSONNEL_CODE" },
  { label: "Họ tên", key: "PERSONNEL_NAME" }, { label: "Chức vụ", key: "JOB_TITLE" }
];

export type PayrollAttachment = { id: string; fileName: string; size: number; createdAt: string };
export type PayrollCyclePerson = { id: string; code: string; fullName: string };
export type PayrollCycleConfigurationInput = {
  expectedRevision: string; name: string; keyword: string; payDate: string | null; description: string;
  showPayslip: boolean; managerIds: string[]; followerIds: string[];
  columns: { key: string; label: string; showOnPayslip: boolean }[];
};
export type PayrollCycleConfiguration = Omit<PayrollCycleConfigurationInput, "expectedRevision" | "columns"> & {
  revision: string; status: PayrollCycleSummary["status"]; people: PayrollCyclePerson[];
  viewerDescriptions?: { scope: "all" | "company" | "branch" | "department"; names: string[] }[];
  linkSummary?: boolean;
  columns: ({ key: string; label: string } & Partial<Omit<PayrollColumn, "key" | "label">>)[];
};
export type PayrollImportRecord = { id: string; name: string; createdAt: string; finishedAt: string; employees: number | null; actor: string | null };
export type PayrollMemberOption = { id: string; code: string; fullName: string; department: { name: string }; position: { name: string } | null };
export type AddPayrollMembers = { mode: "employees"; employeeIds: string[] } |
  { mode: "filters"; match: "all" | "any"; departmentIds: string[]; positionIds: string[] };

export type PayrollCycleSummary = {
  id: string;
  name: string;
  periodStart: string;
  periodEnd: string;
  status: keyof typeof payrollCycleStatusLabels;
  templateId: string | null;
  templateVersion: number | null;
  importedKind?: "primary" | "secondary" | null;
  importedKeyword?: string | null;
  configurationKeyword?: string | null;
  source?: "manual" | "attendance";
  payrollMethod?: "day_work" | "piecework" | null;
  attendanceTemplate?:{id:string;name:string;month:string;from:string;to:string;lockedAt:string|null}|null;
  showPayslip?: boolean;
  usesPiecework?: boolean;
  createdAt?: string;
  createdBy?: string | null;
  applicationDepartments?: string | null;
  applicationPositions?: string | null;
  applicationDepartmentNames?: string[];
  applicationPositionNames?: string[];
  employeeCount?: number;
  calculationProgress?: number | null;
  totals?: { amount: string; currency: string }[];
  _count?: { items: number };
  pinnedTemplate: { name: string; template: { code: string } } | null;
};

export function payrollAttendanceSourceNotice(source:PayrollCycleSummary["attendanceTemplate"]){
  return source?.lockedAt?`Số liệu lấy từ bản chốt “${source.name}” lúc ${new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"}).format(new Date(source.lockedAt))}.` : "Để cập nhật dữ liệu mới nhất của nhân sự ở bảng lương, hãy tính toán lại chấm công của nhân sự ở tháng tương ứng.";
}
