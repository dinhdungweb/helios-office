// Warning expressions use calendar days, independently of document merge formats.
const dayMs = 86400000;
function parseDay(value: string) {
  if (!/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value)) return NaN;
  const [d, m, y] = value.split("/").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCDate() === d && date.getUTCMonth() === m - 1 && date.getUTCFullYear() === y ? +date : NaN;
}

function formatDay(value: string, format: string) {
  const date = new Date(parseDay(value));
  if (!Number.isFinite(+date)) return "";
  const j = date.getUTCDate(),
    n = date.getUTCMonth() + 1,
    year = String(date.getUTCFullYear());
  const month = date.toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  const weekday = date.toLocaleString("en-US", { weekday: "long", timeZone: "UTC" });
  const parts: Record<string, string> = {
    d: String(j).padStart(2, "0"),
    j: String(j),
    D: weekday.slice(0, 3),
    l: weekday,
    S: j >= 11 && j <= 13 ? "th" : (["th", "st", "nd", "rd"][j % 10] ?? "th"),
    F: month,
    M: month.slice(0, 3),
    m: String(n).padStart(2, "0"),
    n: String(n),
    Y: year,
    y: year.slice(-2)
  };
  return (format || "d/m/Y").replace(/\\.|[djDlSFMmnYy]/g, (c) => parts[c] ?? c.slice(1));
}

export function warningLiteral(fn: string, i: number, arg: string) {
  return (
    (fn === "read_money_currency" && i === 1 && /^(VND|USD|EUR|RUB|CNY)$/.test(arg)) ||
    (fn === "date_diff_text" && i >= 2 && i < 5 && /^[\p{L}\p{M} ._-]+$/u.test(arg)) ||
    (fn === "date_diff_text" && i === 5 && /^(ymd|dmy)(_comma)?$/.test(arg)) ||
    (fn === "date_diff_part" && i === 2 && /^(ym|md|yd|y|m|d|year|month|day)$/i.test(arg)) ||
    (fn === "prop" && i === 1 && /^[\p{L}\p{M}\d _.-]+$/u.test(arg)) ||
    (fn === "date_format" && i === 1 && /^[djDlSFMmnYy /.:-]+$/.test(arg))
  );
}

export function warningFunction(fn: string, args: string[]) {
  const [a = "", b = "", unit = "d"] = args;
  if (fn === "prop") {
    for (const line of a.split(/\r?\n/)) {
      const colon = line.indexOf(":");
      if (colon >= 0 && line.slice(0, colon).trim() === b) return line.slice(colon + 1).trim();
    }
    return "";
  }
  if (fn === "date_format") return formatDay(a, b);
  if (!["date_diff", "date_diff_part", "date_diff_text"].includes(fn)) return undefined;
  const x = parseDay(a),
    z = parseDay(b);
  if (!Number.isFinite(x + z)) return "";
  const start = new Date(Math.min(x, z));
  const end = new Date(Math.max(x, z) + (fn === "date_diff_text" ? dayMs : 0));
  const days = (+end - +start) / dayMs;
  if (fn === "date_diff") return String(days + (Number(args[2]) || 0)) + " Ngày";
  let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  if (end.getUTCDate() < start.getUTCDate()) months--;
  const years = Math.floor(months / 12);
  const remainder = (count: number) => {
    const anchor = new Date(+start);
    anchor.setUTCMonth(anchor.getUTCMonth() + count);
    // E.g. the 31st can overflow a shorter month. Borrow a full month instead.
    if (anchor > end) anchor.setUTCMonth(anchor.getUTCMonth(), 0);
    return (+end - +anchor) / dayMs;
  };
  const md = remainder(months);
  if (fn === "date_diff_part") {
    const parts: Record<string, number> = {
      y: years,
      year: years,
      m: months,
      month: months,
      d: days,
      day: days,
      ym: months % 12,
      md,
      yd: remainder(years * 12)
    };
    return String(parts[unit.toLowerCase()] ?? "");
  }
  const [, , year = "năm", month = "tháng", day = "ngày", order = "ymd"] = args;
  const parts = [years && years + " " + year, months % 12 && (months % 12) + " " + month, md && md + " " + day].filter(
    Boolean
  );
  if (order.startsWith("dmy")) parts.reverse();
  return parts.join(order.endsWith("_comma") ? ", " : " ");
}
