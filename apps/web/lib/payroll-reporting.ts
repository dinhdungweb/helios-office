export const payrollConsolidationsPath = "/apps/payroll/consolidations";

export const pieceworkDayLabels = { weekday: "Ngày thường", weekend: "Ngày nghỉ tuần", holiday: "Ngày nghỉ lễ" } as const;

export type PieceworkInput = {
  entryId?: string;
  employeeId: string; productId: string; typeId: string; workDate: string; dayKind: keyof typeof pieceworkDayLabels; quantity: string;
};
export type PieceworkScreen = {
  editable: boolean; from: string; to: string;
  employees: { id: string; name: string; code: string }[];
  products: { id: string; name: string; code: string; unit: string; employeeIds: string[]; types: { id: string; name: string }[] }[];
  entries: (PieceworkInput & { id: string; typeName: string; productName: string; unitPrice: string; value: string })[];
};

export type ConsolidationInput = { name: string; month: string; sources: { cycleId: string; companyId: string }[] };
type ReportSource = ConsolidationInput["sources"][number] & { companyName: string; cycleName: string };
type Report = { id: string; name: string; month: string; createdAt: string; sources: ReportSource[] };
export type ConsolidationScreen = {
  reports: Report[]; companies: { id: string; name: string }[];
  cycles: { id: string; name: string; month: string }[];
};
export type ConsolidationDetail = Report & {
  employeeCount: number;
  rows: (ReportSource & { id: string; name: string; code: string; currency: string; gross: string | null; net: string })[];
  totals: { companyId: string; companyName: string; count: number; currency: string; gross: string | null; net: string }[];
};
