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
