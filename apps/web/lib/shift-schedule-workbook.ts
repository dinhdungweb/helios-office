import { formatOvertimeTotals } from "./attendance-sheet-format";
import { addCalendarDays, type ScheduleCell, type ScheduleGrid } from "./shift-format";

type Employee = ScheduleGrid["employees"][number];

const shortDate = (date: string) => `${date.slice(8)}/${date.slice(5, 7)}`;

export function scheduleFileName(from: string, to: string) {
  const wholeMonth = from.endsWith("-01") && from.slice(0, 7) === to.slice(0, 7) && addCalendarDays(to, 1).endsWith("-01");
  return wholeMonth ? `Bang-phan-ca-[${from.slice(5, 7)}-${from.slice(0, 4)}].xlsx` : `Bang-phan-ca-[${from}_${to}].xlsx`;
}

function cellText(cell: ScheduleCell, codes: Map<string, string>) {
  if (cell.holiday) return cell.holiday.mark || null;
  if (cell.plan?.kind === "auto") return "TĐ";
  const shifts = (cell.shiftIds ?? (cell.shiftId ? [cell.shiftId] : [])).flatMap((id) => codes.get(id) ?? []);
  if (shifts.length) return shifts.join("\n");
  return cell.plan?.kind === "cancel" ? "NTh" : "N";
}

// Same layout as Trial's "Bang-phan-ca-[MM-YYYY].xlsx": two header rows, several shifts of a day on separate lines.
export async function buildScheduleWorkbook(grid: ScheduleGrid, employees: Employee[]) {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  const sheet = workbook.addWorksheet("Sheet1");
  const dates: string[] = [];
  for (let date = grid.from; date <= grid.to; date = addCalendarDays(date, 1)) dates.push(date);
  const codes = new Map(grid.shifts.map((shift) => [shift.id, shift.code]));

  const fixed = ["Mã", "Họ tên", "Vị trí", "Phòng ban"];
  const total = fixed.length + dates.length + 1;
  sheet.addRow([...fixed, "Ngày", ...dates.slice(1).map(() => null), "Công tổng", null]);
  sheet.addRow([...fixed.map(() => null), ...dates.map(shortDate), "Số công", "Số giờ"]);
  for (const employee of employees) {
    const days = new Map(employee.days.map((cell) => [cell.date, cell]));
    sheet.addRow([
      employee.code,
      employee.fullName,
      employee.position?.name ?? null,
      employee.department.parentName ? `${employee.department.parentName}/${employee.department.name}` : employee.department.name,
      ...dates.map((date) => {
        const cell = days.get(date);
        const employed = (!employee.startDate || date >= employee.startDate) && (!employee.endDate || date <= employee.endDate);
        return cell && employed ? cellText(cell, codes) : null;
      }),
      employee.summary?.workUnits ?? 0,
      employee.summary?.totalHours ?? 0
    ]);
  }
  // Give blank cells a border too, as Trial does.
  sheet.eachRow((row) => { for (let column = 1; column <= total + 1; column += 1) row.getCell(column); });
  fixed.forEach((_, index) => sheet.mergeCells(1, index + 1, 2, index + 1));
  sheet.mergeCells(1, fixed.length + 1, 1, fixed.length + dates.length);
  sheet.mergeCells(1, total, 1, total + 1);
  formatOvertimeTotals(sheet, 2);
  return workbook;
}

export async function downloadScheduleWorkbook(grid: ScheduleGrid, employees: Employee[]) {
  const workbook = await buildScheduleWorkbook(grid, employees);
  const url = URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = scheduleFileName(grid.from, grid.to);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
