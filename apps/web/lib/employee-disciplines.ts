export const disciplineExecutions = {
  settled: "Đã bồi hoàn",
  payroll: "Trừ vào lương"
} as const;

export type EmployeeDiscipline = {
  id: string;
  penaltyName: string;
  decisionNumber: string;
  decisionDate: string;
  effectiveDate: string;
  issuingAuthority: string | null;
  reason: string | null;
  compensation: number | null;
  execution: keyof typeof disciplineExecutions | null;
};

export type EmployeeDisciplines = {
  permissions: { canAdd: boolean; canViewCompensation: boolean; canSetCompensation: boolean };
  entries: EmployeeDiscipline[];
  penalties: { id: string; violation: string }[];
};

export type EmployeeDisciplinesResult = { ok: true; data: EmployeeDisciplines } | { ok: false; error: string };
