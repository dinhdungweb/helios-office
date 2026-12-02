// HR-19 (Phase 4 task 7): personnel decisions as /personnel-decisions returns them.
export type DecisionKind = "transfer" | "appointment" | "dismissal" | "salary_adjustment";
type Ref = { id: string; name: string } | null;
type Terms = { department: Ref; position: Ref; jobTitle: Ref; manager: Ref };

export type DecisionSummary = {
  id: string;
  code: string;
  status: string;
  statusGroup: "pending" | "approved" | "rejected" | "other";
  kind: DecisionKind;
  kindLabel: string;
  number: string;
  decidedDate: string;
  effectiveDate: string;
  applied: boolean;
  requester: { id: string; fullName: string };
  employees: { id: string; code: string; fullName: string; departmentName: string | null }[];
  hasSalary: boolean;
  createdAt: string;
};

export type DecisionDetail = DecisionSummary & {
  issuer: string | null;
  reason: string | null;
  note: string | null;
  appliedAt: string | null;
  items: {
    employeeId: string;
    employeeCode: string;
    employeeName: string;
    before: Terms;
    after: Terms;
    changesTerms: boolean;
    salary: { hidden: boolean; lines: { componentId: string; name: string; amount: number | null }[]; insuranceSalary: number | null } | null;
  }[];
  steps: { id: string; name: string; status: string; assignees: { id: string; fullName: string; status: string }[] }[];
};

export const DECISION_KIND_OPTIONS: { value: DecisionKind; label: string }[] = [
  { value: "transfer", label: "Quyết định điều chuyển" },
  { value: "appointment", label: "Quyết định bổ nhiệm" },
  { value: "dismissal", label: "Quyết định miễn nhiệm" },
  { value: "salary_adjustment", label: "Quyết định điều chỉnh lương" }
];

export const DECISION_STATUS_LABEL: Record<string, string> = {
  active: "Đang chờ duyệt",
  skipped: "Bỏ qua",
  draft: "Nháp",
  pending: "Chờ duyệt",
  returned: "Bị trả lại",
  approved: "Đã duyệt",
  rejected: "Không duyệt",
  cancelled: "Đã huỷ",
  recalled: "Đã thu hồi"
};

export const DECISION_STATUS_TONE: Record<string, string> = {
  pending: "is-warning",
  returned: "is-warning",
  draft: "is-warning",
  approved: "is-active",
  rejected: "is-ended",
  cancelled: "is-ended",
  recalled: "is-ended"
};
