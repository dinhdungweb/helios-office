import type { DiscussionContent, ThreadFields } from "./discussion";
// CT-01 → CT-12 (Phase 4 task 5): contracts as the API returns them, shared by loaders and boards.
import type { SalaryProfile } from "@/lib/salary-profiles";

export type ContractStatus = "not_started" | "active" | "expired" | "superseded" | "terminated";
export type TerminationReason = "resignation" | "new_contract" | "termination_decision";

type Named = { id: string; name: string | null } | null;

export type ContractType = { id: string; code: string; name: string; durationMonths: number | null; isProbation: boolean; description: string | null; status: "active" | "archived"; createdAt: string };

export type ContractSummary = {
  id: string;
  code: string | null;
  employee: { id: string; code: string; fullName: string; departmentName: string | null };
  contractType: { id: string | null; code: string; name: string; isProbation: boolean };
  updatedAt?: string;
  authorizationNumber?: string | null;
  currencyCode?: string | null;
  exchangeRate?: string | null;
  creatorName?: string | null;
  approved?: boolean;
  savedDirectly?: boolean;
  canManage?: boolean;
  jobLevel?: Named;
  storedStatus: "active" | "superseded" | "terminated";
  status: ContractStatus;
  startDate: string;
  endDate: string | null;
  effectiveEnd: string | null;
  signedDate: string | null;
  signer: { id: string; fullName: string | null } | null;
  department: Named;
  position: Named;
  jobTitle: Named;
  workplace: Named;
  workMode: string | null;
  workingHours: string | null;
  terminatedAt: string | null;
  terminationReason: TerminationReason | null;
  terminationNote: string | null;
  renewedFromId: string | null;
  note: string | null;
  appendixCount: number;
  createdAt: string;
};

export type ContractAppendix = {
  noteHtml?: string | null;
  termination?: { date:string; reason:TerminationReason; originalEnd:string|null; resignationId:string|null; resignationName:string|null } | null;
  creatorName?: string | null;
  jobLevel?: Named;
  signer?: {id:string;fullName:string|null}|null;
  id: string;
  code: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  signedDate: string | null;
  note: string | null;
  hasSalary: boolean;
  changes: { department: Named; position: Named; jobTitle: Named; workplace: Named; workMode: string | null; workingHours: string | null };
  createdAt: string;
};

export type ContractDetail = ContractSummary & {
  employeeStatus?: "active" | "onboarding" | "offboarding" | "resigned";
  authorizationNumber?: string | null;
  currencyCode?: string | null;
  exchangeRate?: string | null;
  comments?: (DiscussionContent & ThreadFields & { createdAt: string; authorName: string })[];
  history?: { id: string; action: string; createdAt: string; authorName: string }[];
  permissions: { canManage: boolean; canViewSalary: boolean; canViewContractSalary?: boolean; canManageSalary: boolean };
  salary: { basicSalary: number | null; insuranceSalary: number | null; allowances: { componentId: string; name: string; amount: number }[] } | null;
  salaryProfiles: SalaryProfile[];
  appendixAllowanceUnits?: Record<string, string | null>;
  maskedSalaryPeriods?: { appendixId?: string; allowanceNames?: string[]; effectiveFrom: string; names: string[] }[];
  nextAppendixCode?: string;
  appendices: ContractAppendix[];
  files: { id: string; purpose?: string; uploadedBy?: { displayName: string } | null; fileName: string; mimeType: string; size: number; createdAt: string }[];
  renewedFrom: { id: string; code: string | null } | null;
  renewedBy: { id: string; code: string | null } | null;
};

export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = {
  not_started: "Chưa hiệu lực",
  active: "Đang hiệu lực",
  expired: "Hết hiệu lực",
  superseded: "Đã gia hạn",
  terminated: "Đã thanh lý"
};

export const CONTRACT_STATUS_TONE: Record<ContractStatus, string> = {
  not_started: "is-warning",
  active: "is-active",
  expired: "is-ended",
  superseded: "is-ended",
  terminated: "is-ended"
};

// 1Office's "Lý do thanh lý" list.
export const TERMINATION_REASON_LABEL: Record<TerminationReason, string> = {
  resignation: "Thôi việc",
  new_contract: "Ký hợp đồng mới",
  termination_decision: "Quyết định chấm dứt HĐLĐ"
};

export const WORK_MODE_OPTIONS = [
  { value: "fulltime", label: "Toàn thời gian" },
  { value: "parttime", label: "Bán thời gian" },
  { value: "collaborator", label: "Cộng tác viên" },
  { value: "expert", label: "Chuyên gia" },
  { value: "shift", label: "Theo ca" },
  { value: "product", label: "Khoán sản phẩm" },
  { value: "task", label: "Khoán công việc" },
  { value: "remote", label: "Làm việc từ xa" },
  { value: "hybrid", label: "Kết hợp" }
];

export const WORK_MODE_LABEL: Record<string, string> = Object.fromEntries(WORK_MODE_OPTIONS.map((option) => [option.value, option.label]));

export const isEnded = (status: ContractStatus) => status === "expired" || status === "superseded" || status === "terminated";
