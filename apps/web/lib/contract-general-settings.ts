import type { CategoryHistory, CategoryHistoryQuery, SettingDifference } from "./personnel-category-types";

export type ContractGeneralSettings = {
  pattern: string;
  counter: number;
  allowCodeEdit: boolean;
  requireApproval: boolean;
  allowSalaryView: boolean;
  excludeExpiredSalary: boolean;
  updatedAt: string | null;
};

export type SettingsHistoryItem = {
  id: string;
  actor: string;
  createdAt: string;
  changes: string[];
  details?: SettingDifference[];
  action: "update" | "create";
};

const companyDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" });

export function filterSettingsHistory(items: SettingsHistoryItem[], query: CategoryHistoryQuery): CategoryHistory {
  const filtered = items.filter(item => {
    if (query.action && item.action !== query.action) return false;
    const day = companyDay.format(new Date(item.createdAt));
    return (!query.from || day >= query.from) && (!query.to || day <= query.to);
  });
  const page = Number.isSafeInteger(query.page) && query.page! > 0 ? query.page! : 1;
  const end = page * 30;
  return {
    entries: filtered.slice(end - 30, end).map(({ changes, ...item }) => ({ ...item, changedFields: changes })),
    nextPage: end < filtered.length ? page + 1 : null
  };
}
