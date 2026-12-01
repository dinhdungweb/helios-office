export const personnelBoardPath = "/apps/personnel/board";

export const reportTabs = [
  { key: "report", label: "Báo cáo" },
  { key: "indicators", label: "Báo cáo chỉ số" },
  { key: "summary", label: "Tổng hợp" }
] as const;

export type ReportTab = (typeof reportTabs)[number]["key"];
export type PersonnelBoardTab = ReportTab | "ds-stream";
export const reportPeriods = [
  { key: "current", label: "Tháng hiện tại", description: "Ngày tạo trong tháng hiện tại" },
  { key: "previous", label: "Tháng trước", description: "Ngày tạo trong tháng trước" },
  { key: "year", label: "Năm hiện tại", description: "Ngày tạo trong năm hiện tại" },
  { key: "all", label: "Tất cả thời gian", description: "Ngày tạo trong tất cả thời gian" }
] as const;
export type ReportPeriod = (typeof reportPeriods)[number]["key"];

export const widgetLabels = {
  active: "Nhân sự đang làm việc",
  expiring: "NS sắp hết hạn hợp đồng",
  newContracts: "Hợp đồng mới",
  headcount: "Tổng số nhân sự hiện tại",
  resigned: "Nhân sự nghỉ việc",
  newEmployees: "Nhân sự mới",
  gender: "Biểu đồ nhân sự theo giới tính",
  departments: "Biểu đồ nhân sự theo phòng ban",
  contractTypes: "Biểu đồ nhân sự theo loại hợp đồng",
  positions: "Biểu đồ nhân sự theo vị trí"
} as const;

export type WidgetKey = keyof typeof widgetLabels;
export const reportWidgetKeys = Object.keys(widgetLabels) as WidgetKey[];

export const defaultWidgets: Record<ReportTab, readonly WidgetKey[]> = {
  report: [],
  indicators: ["active", "expiring", "newContracts", "departments", "positions", "contractTypes", "gender"],
  summary: ["gender", "departments", "contractTypes", "positions", "expiring", "headcount", "resigned", "newEmployees", "newContracts", "active"]
};

export function sanitizeReportWidgets(value: unknown, tab: ReportTab): WidgetKey[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((key): key is WidgetKey => reportWidgetKeys.includes(key as WidgetKey)))]
    : [...defaultWidgets[tab]];
}

export function reportPreferenceScope(tab: ReportTab) {
  return `personnel.board.${tab}`;
}
