import { addCalendarDays } from "./shift-format";

export type ShiftPlanMode = "weekly" | "fixed" | "cycle" | "range";
export type ShiftPlanRow = { id: string; employeeIds: string[]; date: string; slots: Record<string, string> };
export const PLAN_WEEKDAYS = [
  ["mon", "Thứ 2"], ["tue", "Thứ 3"], ["wed", "Thứ 4"], ["thu", "Thứ 5"], ["fri", "Thứ 6"],
  ["sat-odd", "Thứ 7 (lẻ)"], ["sat-even", "Thứ 7 (chẵn)"], ["sun", "Chủ nhật"]
] as const;

export function planColumns(mode: ShiftPlanMode, from: string, to: string, cycle: number): Array<{ key: string; label: string }> {
  if (mode === "weekly") return PLAN_WEEKDAYS.map(([key, label]) => ({ key, label }));
  if (mode === "fixed") return [{ key: "fixed", label: "Ca" }];
  if (mode === "cycle") return Array.from({ length: Math.min(31, Math.max(1, cycle || 1)) }, (_, index) => ({ key: String(index), label: `Ngày ${index + 1}` }));
  const days = Math.round((Date.parse(to || from) - Date.parse(from)) / 86400000) + 1;
  return Array.from({ length: Number.isFinite(days) ? Math.min(366, Math.max(0, days)) : 0 }, (_, index) => {
    const key = addCalendarDays(from, index);
    return { key, label: key.split("-").reverse().join("/") };
  });
}

export function buildShiftPlan(mode: ShiftPlanMode, from: string, to: string, cycle: number, rows: ShiftPlanRow[], employment: Array<{ id: string; startDate?: string | null; endDate?: string | null }>) {
  if (mode !== "fixed" && (!from || !to || to < from || (Date.parse(to) - Date.parse(from)) / 86400000 > 365)) throw new Error("Chọn Từ ngày và Đến ngày, tối đa 366 ngày.");
  const byId = new Map(employment.map((person) => [person.id, person]));
  const cells = new Map<string, { employeeId: string; date: string; shiftId: string | null }>();
  for (const row of rows) {
    const dates = mode === "fixed" ? [row.date] : Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1 }, (_, i) => addCalendarDays(from, i));
    for (const date of dates) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Chọn ngày phân ca hợp lệ.");
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
      // Odd/even Saturdays are their occurrence within this month (1st/3rd/5th vs 2nd/4th).
      const weekKey = weekday === 6 ? (Math.ceil(Number(date.slice(8)) / 7) % 2 ? "sat-odd" : "sat-even") : ["sun", "mon", "tue", "wed", "thu", "fri"][weekday];
      const key = mode === "fixed" ? "fixed" : mode === "weekly" ? weekKey : mode === "cycle" ? String(Math.round((Date.parse(date) - Date.parse(from)) / 86400000) % Math.max(1, cycle)) : date;
      const value = row.slots[key];
      if (!value) continue; // An empty picker leaves the existing schedule intact.
      for (const employeeId of row.employeeIds) {
        const employee = byId.get(employeeId);
        if (!employee || (employee.startDate && date < employee.startDate) || (employee.endDate && date > employee.endDate)) continue;
        const cell = { employeeId, date, shiftId: value === "off" ? null : value };
        const id = `${employeeId}:${date}`;
        if (cells.has(id) && cells.get(id)?.shiftId !== cell.shiftId) throw new Error("Một nhân sự đang có hai ca khác nhau trong cùng ngày. Kiểm tra lại các dòng phân công.");
        cells.set(id, cell);
      }
    }
  }
  if (!cells.size) throw new Error("Chọn đối tượng áp dụng và ít nhất một ca.");
  if (cells.size > 5000) throw new Error("Mỗi lần xếp tối đa 5000 ô. Hãy chia nhỏ nhóm người hoặc khoảng ngày.");
  return [...cells.values()];
}
