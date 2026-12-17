// AT-39: shapes returned by GET /attendance-reports and GET /attendance-reports/:key.
export type AttendanceReportPerson = { id: string; code: string; fullName: string };

export type AttendanceReportCatalog = {
  items: Array<{ key: string; title: string; description: string | null; viewers: AttendanceReportPerson[]; configurable: boolean }>;
  canManage: boolean;
  people: AttendanceReportPerson[];
};

export type AttendanceReportColumn = { key: string; label: string; group?: string; align?: "left" | "center" | "right" };
export type AttendanceReportCell = string | number | null;
export type AttendanceReportRow = { id: string; employeeId?: string; departmentId?: string; positionId?: string; group?: string; cells: Record<string, AttendanceReportCell> };

export type AttendanceReportData = {
  key: string; title: string; heading: string; from: string; to: string; month: string;
  columns: AttendanceReportColumn[]; rows: AttendanceReportRow[];
  total: number; page: number; limit: number; pageCount: number;
  departments: Array<{ id: string; name: string }>;
};

export type AttendanceReportFilters = { workStatus?: "yes" | "no"; viewBy?:"month"|"quarter"|"year"; departmentIds?:string; from?: string; to?: string; month?: string; departmentId?: string; positionId?: string; templateId?: string; q?: string; page?: number; limit?: number };

// Reports that let the user switch timesheet board (1Office "Xem theo") and monthly ones.
export const REPORTS_WITH_BOARD = new Set(["late", "early", "work-time", "department-hours", "summary"]);
export const MONTHLY_REPORTS = new Set(["overtime-total"]);
export const REPORTS_WITHOUT_VIEWERS = new Set(["overtime-total"]);
