import { templateCellDisplay } from "./attendance-template-cell-display";
import { attendanceTemplateExport } from "./attendance-template-export";
import type { TemplateReport } from "./attendance-template-types";

export type SharedBoard = {
  id: string; name: string; from: string; to: string; locked: boolean;
  departments: string[]; positions: string[];
};

// Use exactly the same board columns, formula results and Excel values for both
// paths. Never serialize the source template, grants, or employee records.
export function projectSharedBoard(report: TemplateReport, exporting = false) {
  const { page, limit, pageCount, total, from, to } = report;
  const { headers, rows, subheaders } = attendanceTemplateExport(report);
  const offset = (page - 1) * limit;
  for (const row of rows) row[0] = Number(row[0]) + offset;
  const showDates = !report.template.displayColumns?.length || report.template.displayColumns.includes("dates");
  const days = exporting || !showDates ? [] : report.items.map(row => Object.fromEntries(
    row.cells.map(cell => [cell.date, templateCellDisplay(cell, report.today)])
  ));
  return { page, limit, pageCount, total, from, to, headers, rows, subheaders, days };
}
export type SharedReport = ReturnType<typeof projectSharedBoard>;
