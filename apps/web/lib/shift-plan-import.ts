import type { Workbook } from "exceljs";
import type { AssignmentConfig, AssignmentOptions, AssignmentRow } from "./assignment-plan";
import { addCalendarDays, minuteToTime, monthRange, timeToMinute, type ShiftRecord } from "./shift-format";

export type ImportKind = "individual" | "mobile";
export const PLAN_IMPORT_LABEL = {
  individual: "Nhập phân ca cá nhân theo ngày", mobile: "Nhập phân ca lưu động theo ngày"
};

type CellShift = Pick<ShiftRecord, "id" | "code" | "name" | "startMinute" | "endMinute">;
const specialShifts = new Map([["n", "off"], ["nghỉ tuần", "off"], ["nth", "cancel"], ["nghỉ thường/hủy ca", "cancel"], ["tđ", "auto"], ["tự động lấy ca", "auto"]]);
const normalize = (value: string) => value.trim().normalize("NFC").toLocaleLowerCase("vi");

function readDate(text: string, date: unknown, month: string) {
  if (date instanceof Date && Number.isFinite(date.getTime())) return date.toISOString().slice(0, 10);
  if (/^\d{1,2}$/.test(text)) return `${month}-${text.padStart(2, "0")}`;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const localized = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (localized) return `${localized[3]}-${localized[2].padStart(2, "0")}-${localized[1].padStart(2, "0")}`;
  return null;
}

export function parseShiftPlanImport(workbook: Workbook, kind: ImportKind, month: string, options: AssignmentOptions, shifts: CellShift[]) {
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 4) throw new Error("Tệp cần có tiêu đề và ít nhất một dòng nhân sự từ dòng 4.");
  if (sheet.rowCount > 1000) throw new Error("Tệp có hơn 1.000 dòng. Xóa các dòng trống thừa và thử lại.");
  const mobile = kind === "mobile";
  const firstDayColumn = mobile ? 7 : 5;
  const dates = new Map<number, string>();
  for (let column = firstDayColumn; column < firstDayColumn + 31; column++) {
    const cell = sheet.getRow(3).getCell(column);
    if (!cell.text.trim()) continue;
    const date = readDate(cell.text.trim(), cell.value, month);
    const parsed = date ? new Date(`${date}T00:00:00Z`) : null;
    if (!date || !parsed || !Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || !date.startsWith(month + "-")) {
      throw new Error(`Ô ${cell.address} cần là ngày hợp lệ trong tháng ${month}.`);
    }
    if ([...dates.values()].includes(date)) throw new Error(`Ngày ${date} bị lặp ở hàng tiêu đề.`);
    dates.set(column, date);
  }
  if (!dates.size) throw new Error("Nhập các ngày phân ca tại dòng 3 của tệp mẫu.");

  const peopleByCode = new Map(options.employees.map((employee) => [normalize(employee.code), employee]));
  const peopleByAttendanceCode = new Map<string, typeof options.employees>();
  for (const employee of options.employees) {
    if (!employee.attendanceCode?.trim()) continue;
    const key = normalize(employee.attendanceCode);
    const matches = peopleByAttendanceCode.get(key) ?? [];
    peopleByAttendanceCode.set(key, [...matches, employee]);
  }
  const usedDates = new Set<string>();
  const rows: AssignmentRow[] = [];
  const newHours = new Set<string>();
  const lookupShift = new Map(shifts.map((shift) => [normalize(shift.code), shift.id]));
  const categoryValue = mobile ? "" : normalize(sheet.getCell("E1").text);
  if (categoryValue && !["hành chính", "ca kíp"].includes(categoryValue)) throw new Error("Ô E1 phải là Hành chính hoặc Ca kíp.");
  const category = categoryValue === "ca kíp" || mobile ? "rotating" : "regular";
  for (let number = 4; number <= sheet.rowCount; number++) {
    const row = sheet.getRow(number);
    const slots: Record<string, string[]> = {};
    for (let column = firstDayColumn; column < firstDayColumn + 31; column++) {
      const cell = row.getCell(column);
      if (!cell.text.trim()) continue;
      const date = dates.get(column);
      if (!date) throw new Error(`Ô ${cell.address} có ca nhưng cột chưa có ngày.`);
      const codes = cell.text.split(",").map(normalize).filter(Boolean);
      slots[date] = codes.map((code) => {
        const byCode = specialShifts.get(code) ?? lookupShift.get(code);
        if (byCode) return byCode;
        if (mobile && /^\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}$/.test(code)) {
          const range = code.split(/[-–]/).map((value) => value.trim().padStart(5, "0"));
          const matches = shifts.filter((shift) => minuteToTime(shift.startMinute) === range[0] && minuteToTime(shift.endMinute) === range[1]);
          if (matches.length === 1) return matches[0].id;
          if (matches.length > 1) throw new Error(`Ô ${cell.address}: nhiều ca trùng giờ, hãy nhập mã ca.`);
          const [start, end] = range.map(timeToMinute);
          if (start === null || end === null || start === end) throw new Error(`Ô ${cell.address}: giờ ca không hợp lệ.`);
          const token = `@mobile:${start}-${end}`;
          newHours.add(token);
          return token;
        }
        throw new Error(`Ô ${cell.address}: không tìm thấy ca ${code}.`);
      });
      if (!codes.length || new Set(slots[date]).size !== slots[date].length) throw new Error(`Ô ${cell.address} có danh sách ca không hợp lệ.`);
      usedDates.add(date);
    }
    if (!Object.keys(slots).length) continue;
    const code = normalize(row.getCell(2).text);
    const matching = peopleByAttendanceCode.get(code);
    if (matching && matching.length > 1) throw new Error(`Dòng ${number}: mã chấm công trùng trên nhiều hồ sơ.`);
    const employee = matching?.[0] ?? peopleByCode.get(code);
    if (!employee) throw new Error(`Dòng ${number}: mã nhân sự ở cột B trống hoặc ngoài phạm vi phân ca.`);
    const entry: AssignmentRow = { id: `excel-${number}`, employeeIds: [employee.id], date: [...Object.keys(slots)].sort()[0], slots };
    if (mobile) {
      const requestedDepartment = normalize(row.getCell(4).text);
      const requestedPosition = normalize(row.getCell(5).text);
      const dep = requestedDepartment ? options.departments.filter(({ code, name }) => normalize(code ?? "") === requestedDepartment || normalize(name) === requestedDepartment) : options.departments.filter(({ id }) => id === employee.department.id);
      const pos = requestedPosition ? options.positions.filter(({ name }) => normalize(name) === requestedPosition) : options.positions.filter(({ id }) => id === employee.position?.id);
      if (dep.length !== 1 || pos.length !== 1) throw new Error(`Dòng ${number}: chọn một phòng ban và vị trí hỗ trợ hợp lệ.`);
      const auto = normalize(row.getCell(6).text);
      if (auto && auto !== "có" && auto !== "không") throw new Error(`Dòng ${number}: cột Chấm công tự động chỉ nhận Có hoặc Không.`);
      entry.departmentId = dep[0].id;
      entry.positionId = pos[0].id;
      entry.autoAttendance = auto === "có";
    }
    rows.push(entry);
  }
  const used = [...usedDates].sort();
  if (!rows.length) throw new Error("Tệp chưa có ca hợp lệ để nhập.");
  if (rows.length > 200) throw new Error("Mỗi phiếu nhận tối đa 200 dòng có ca. Hãy chia nhỏ tệp.");
  const title = sheet.getCell("A1").text.trim() || `Phân ca nhập ${month}`;
  if (title.length > 180) throw new Error("Tiêu đề phiếu tại ô A1 dài quá 180 ký tự.");
  const config: AssignmentConfig = { kind, category, mode: "range", from: used[0], to: used.at(-1)!, cycle: 1, conditions: [], rows, fileIds: [] };
  return { title, config, dayCount: used.length, newHours: newHours.size };
}

export function shiftPlanImportTemplate(workbook: Workbook, kind: ImportKind, month: string) {
  const sheet = workbook.addWorksheet("Phân ca", { views: [{ state: "frozen", xSplit: 2, ySplit: 3 }] });
  const mobile = kind === "mobile";
  sheet.getCell("A1").value = `Phân ca ${month}`;
  if (!mobile) sheet.getCell("E1").value = "Hành chính";
  sheet.getCell("A2").value = "Nhập dữ liệu từ dòng 4. Giữ nguyên các cột của mẫu.";
  const range = monthRange(`${month}-01`);
  const dates = Array.from({ length: Number(range.to.slice(-2)) }, (_, index) => addCalendarDays(range.from, index));
  sheet.getRow(3).values = ["STT", "Mã nhân sự", "Họ và tên", "Phòng ban", ...(mobile ? ["Vị trí hỗ trợ", "Chấm công tự động"] : []), ...dates];
  sheet.getRow(3).font = { bold: true };
  for (let column = 1; column <= dates.length + (mobile ? 6 : 4); column++) sheet.getColumn(column).width = column <= 6 ? 20 : 13;
}
