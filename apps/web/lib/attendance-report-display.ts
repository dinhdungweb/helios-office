import type { AttendanceReportColumn, AttendanceReportRow } from "./attendance-report-types";

export const scrollingReports = new Set(["work-time", "department-hours", "overtime-total"]);
export const displayBatch = 20;

function groupLabel(index: number) {
  let text = "";
  for (let n = index; n; n = Math.floor((n - 1) / 26)) text = String.fromCharCode(65 + (n - 1) % 26) + text;
  return text;
}

// The monthly report places department labels in the name column, not in a merged cell.
export function reportGrid(key: string, columns: AttendanceReportColumn[], rows: AttendanceReportRow[], offset = 0) {
  if (key !== "overtime-total") return { columns, rows };
  let groups = 0;
  const lines: AttendanceReportRow[] = [];
  rows.forEach((row, i) => {
    if (row.group && row.group !== rows[i - 1]?.group) {
      lines.push({ id: "group:" + row.id, group: row.group, cells: { ordinal: groupLabel(++groups), fullName: row.group } });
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
