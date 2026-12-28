import { paths } from "./mail-types";
export type Condition = { field: string; op: string; value: string };
export type HistoryView = { q?: string; groups?: Condition[][]; sort?: string; asc?: boolean };
export const historyFields = {
  date: "Gửi lúc",
  by: "Người gửi",
  subject: "Tiêu đề",
  type: "Loại tài khoản",
  status: "Trạng thái",
  today: "Ngày hiện tại",
  count: "Số lần gửi lại",
};
export const sortFields = ["date", "type", "by", "subject", "status"] as const;
export function readView(raw?: string): HistoryView {
  try {
    const v = JSON.parse(raw || "{}");
    return v && typeof v === "object" && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}
export function historyUrl(filter = "", view: HistoryView = {}, page = 1) {
  const params = new URLSearchParams();
  if (filter) params.set("filter", filter);
  if (view.q || view.groups?.length || view.sort) params.set("view", JSON.stringify(view));
  if (page > 1) params.set("page", String(page));
  return paths.mail_histories + (params.size ? "?" + params : "");
}
export function propertyUrl(label: string, text: string, date: string, filter: string, view: HistoryView) {
  if (!text || text === "--") return;
  const field = Object.entries(historyFields).find(([, name]) => name === label)?.[0];
  if (!field || !["date", "status", "count", "type"].includes(field)) return;
  const value =
    field === "status"
      ? text === "Lỗi"
        ? "failed"
        : "sent"
      : field === "date"
        ? new Date(Date.parse(date) + 7 * 3600000).toISOString().slice(0, 16)
        : text;
  return historyUrl(filter, { ...view, groups: [[{ field, op: field === "date" ? "minute" : "eq", value }]] });
}
