import type { AttendanceReportColumn, AttendanceReportRow, AttendanceReportData } from "./attendance-report-types";

export const scrollingReports = new Set(["work-time", "department-hours", "overtime-total"]);
export const displayBatch = 20;

// Column proportions from the three single-header reports in Trial 553.
// Leave the final column flexible and let long personnel codes widen the grid.
export const punctualityWidths: Partial<Record<string, readonly number[]>> = {
  late: [8.37, 17.08, 9.04, 5.7, 9.42, 9.99, 8.85, 8.56, 12.74],
  early: [8.37, 17.25, 9.13, 5.75, 9.52, 10.09, 8.94, 8.65, 12.4],
  summary: [8.37, 16.1, 8.52, 5.37, 10.47, 11.3, 10.04, 10.86, 9.72],
};

export function punctualityCell(report: string, key: string, value: AttendanceReportRow["cells"][string]) {
  if (!punctualityWidths[report]) return undefined;
  if (["department", "position"].includes(key) && !value) return "";
  if (report === "summary" && (key === "lateFine" || key === "earlyFine") && value === 0)
    return "--";
  return undefined;
}

// Trial offers bulk expansion on small reports but only scrolling on large
// results. This UI budget never limits server paging or Excel downloads.
export function canExpandReport(total: number) {
  return total > displayBatch && total <= 1_000;
}

// Keep the existing page visible until every remaining page has passed validation.
export async function remainingReportRows(
  first: Pick<AttendanceReportData, "columns" | "total" | "limit">,
  loaded: AttendanceReportRow[],
  fetchPage: (page: number) => Promise<Pick<AttendanceReportData, "rows" | "columns" | "total" | "page" | "limit">>,
) {
  const rows = loaded.slice();
  if (first.limit < 1 || !rows.length || rows.length % first.limit !== 0) throw new Error("Vui lòng tải lại báo cáo.");
  for (let page = rows.length / first.limit + 1; rows.length < first.total; page++) {
    const next = await fetchPage(page);
    if (next.page !== page || next.limit !== first.limit) throw new Error("Vui lòng tải lại báo cáo.");
    checkReportPage(first, rows, next);
    rows.push(...next.rows);
  }
  return rows.slice(loaded.length);
}

export function reportPeriod(month: string, from: string, to: string, view?: "month" | "quarter" | "year") {
  if (view === "year") return month.slice(0, 4);
  if (view === "quarter") return Math.ceil(Number(month.slice(5)) / 3) + "/" + month.slice(0, 4);
  if (view === "month") return month.slice(5) + "/" + month.slice(0, 4);
  return [from, to].map(value => value.split("-").reverse().join("/")).join(" - ");
}

function groupLabel(index: number) {
  let text = "";
  for (let n = index; n; n = Math.floor((n - 1) / 26)) text = String.fromCharCode(65 + (n - 1) % 26) + text;
  return text;
}

// The monthly report places department labels in the name column, not in a merged cell.
export function reportGrid(key: string, columns: AttendanceReportColumn[], rows: AttendanceReportRow[], offset = 0, complete = true) {
  if (key !== "overtime-total") return { columns, rows };
  let groups = 0;
  const lines: AttendanceReportRow[] = [];
  rows.forEach((row, i) => {
    if (row.group && row.group !== rows[i - 1]?.group) {
      const cells: AttendanceReportRow["cells"] = { ordinal: groupLabel(++groups), fullName: row.group };
      let end = i + 1;
      while (end < rows.length && rows[end].group === row.group) end++;
      // A department can span pages. Never show a partial subtotal.
      if ((i > 0 || offset === 0) && (end < rows.length || complete)) {
        for (const column of columns) {
          if (!column.group) continue;
          let minutes = 0;
          for (let j = i; j < end; j++) {
            const hours = rows[j].cells[column.key];
            if (typeof hours === "number") minutes += Math.round(hours * 60);
          }
          cells[column.key] = Math.round(minutes * 100 / 60) / 100;
        }
      }
      lines.push({ id: "group:" + row.id, group: row.group, cells });
    }
    lines.push({ id: row.id, cells: { ...row.cells, ordinal: offset + i + 1 } });
  });
  const ordinal: AttendanceReportColumn = { key: "ordinal", label: "STT", align: "center" };
  return { columns: [ordinal, ...columns], rows: lines };
}

export function checkReportPage(first: {total: number; columns: AttendanceReportColumn[]}, previous: AttendanceReportRow[],
  next: {total: number; columns: AttendanceReportColumn[]; rows: AttendanceReportRow[]; page: number; limit: number}) {
  const ids = new Set(previous.map(row => row.id));
  if (next.total !== first.total || JSON.stringify(first.columns) !== JSON.stringify(next.columns)
    || (next.page - 1) * next.limit !== previous.length
    || next.rows.length !== Math.min(next.limit, first.total - previous.length)
    || next.rows.some(row => ids.has(row.id)) || new Set(next.rows.map(row => row.id)).size !== next.rows.length) {
    throw new Error("Báo cáo vừa thay đổi. Vui lòng tải lại trang.");
  }
}

// Trial uses monthly filenames for three legacy reports, even in the daily view.
export function reportWorkbookName(
  report: Pick<AttendanceReportData, "key" | "month" | "heading" | "from" | "to">,
  view?: "month" | "quarter" | "year",
  now = new Date(),
) {
  const { key, month, heading, from, to } = report;
  const prefix = new Map([
    ["early", "Bao-cao-ve-som"],
    ["work-time", "Bao-cao-chi-tiet-thoi-gian-lam-viec"],
    ["department-hours", "Bao-cao-gio-lam-viec-theo-phong-ban"],
  ]).get(key);
  if (prefix) return `${prefix}[${month.slice(5)}-${month.slice(0, 4)}].xlsx`;

  let period = reportPeriod(month, from, to, view);
  if (key === "overtime-total") {
    // The export suffix records the current month-to-date, independently of the selected period.
    const today = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
    }).format(now);
    period = reportPeriod(month, from, to, view ?? "month") + " " +
      reportPeriod(month, today.slice(0, 8) + "01", today);
  }
  return (heading + " " + period).replaceAll("/", "_") + ".xlsx";
}
