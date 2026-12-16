import type { Worksheet } from "exceljs";

// Measured on Trial's import templates and daily request reports.
export function formatAttendanceSheet(sheet: Worksheet, headerRows: number) {
  const edge = { style: "thin" } as const;
  const border = { top: edge, bottom: edge, left: edge, right: edge };
  const widths = Array<number>(sheet.columnCount).fill(5);
  sheet.eachRow((row, index) => {
    const heading = index <= headerRows;
    row.font = { name: "Arial", size: 11, bold: heading };
    row.border = border;
    row.alignment = {
      horizontal: heading ? "center" : "left",
      vertical: "middle",
      wrapText: true,
    };
    row.eachCell((cell, column) => {
      if (cell.isMerged && cell.master !== cell) return;
      const length = Math.max(
        ...cell.text.split("\n").map((line) => Array.from(line).length),
      );
      widths[column - 1] = Math.min(
        255,
        Math.max(widths[column - 1], (length * 12) / 10),
      );
    });
  });
  widths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });
}

// Trial sizes the monthly groups by the entire multi-line caption (including
// its line breaks) and limits a single column to 50 Excel character units.
export function formatOvertimeTotals(sheet: Worksheet, headerRows: number) {
  formatAttendanceSheet(sheet, headerRows);
  sheet.columns.forEach((column, index) => {
    const caption = sheet.getCell(headerRows, index + 1).text;
    column.width = Math.min(50, Math.max(column.width ?? 5, Array.from(caption).length * 12 / 10));
  });
}

export function requestReportValue(
  key: string,
  value: string | number | null | undefined,
) {
  if (value !== null && value !== undefined && value !== "") return value;
  return /^(type:|kind:)/.test(key) ||
    ["hours", "leaveHours", "yearHours", "yearLeaveHours"].includes(key)
    ? 0
    : null;
}
