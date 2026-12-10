// AT-50: 1Office "Định dạng thời gian" — how check-in/out times show on timesheets (24 giờ by default).
export type TimeFormat = "24h" | "12h";

const FORMATS: Record<TimeFormat, Intl.DateTimeFormat> = {
  "24h": new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
  "12h": new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: true })
};

// "17:05" or "05:05 PM".
export function clockLabel(value: string | Date, format: TimeFormat = "24h") {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : FORMATS[format].format(date);
}
