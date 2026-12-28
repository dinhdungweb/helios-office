import { BadRequestException } from "@nestjs/common";
import { addDays, isoWeekday, localDate } from "../attendance/engine/zoned-time";
import { parseCalendarDate } from "./assignment-date";

export const PLAN_FIELDS = ["departmentId", "positionId", "jobTitleId", "managerId", "code", "fullName", "attendanceCode", "status", "employeeType", "startDate", "officialStartDate", "endDate"] as const;
export type PlanField = typeof PLAN_FIELDS[number];
export type PlanCondition = { field: PlanField; operator: string; values: string[] };
export type PlanRow = { employeeIds: string[]; date: string; slots: Record<string, string[]>; departmentId?: string; departmentName?: string; positionId?: string; positionName?: string; autoAttendance?: boolean };
export type PlanConfig = { kind: "groups" | "individual" | "mobile"; category: "regular" | "rotating"; mode: "weekly" | "fixed" | "cycle" | "range"; from: string; to: string | null; cycle: number; conditions: PlanCondition[][]; rows: PlanRow[]; fileIds: string[]; source?: "import" };
export type PlanPerson = { id: string; departmentId: string; positionId?: string | null; jobTitleId?: string | null; managerId?: string | null; code?: string; fullName?: string; attendanceCode?: string | null; status?: string; employeeType?: string | null; startDate?: Date | string | null; officialStartDate?: Date | string | null; endDate?: Date | string | null };
export type PlanDay = { shiftIds: string[]; kind: "shifts" | "off" | "cancel" | "auto"; title: string; planId: string; departmentId?: string; departmentName?: string; positionId?: string; positionName?: string; autoAttendance: boolean };
export type StoredPlan = { id: string; title: string; config: unknown; scope: unknown; createdById?: string; updatedAt: Date };
export const PLAN_OPERATORS = ["in", "not_in", "eq", "neq", "contains", "empty", "not_empty", "before", "after", "between", "past", "today", "future", "previous_week", "current_week", "next_week", "previous_month", "current_month", "next_month", "previous_year", "current_year", "next_year", "any"];
const dateFields = new Set(["startDate", "officialStartDate", "endDate"]);
const dateKey = (v: Date | string, timeZone = "Asia/Ho_Chi_Minh") => typeof v === "string" ? v.slice(0, 10) : localDate(v.getTime(), timeZone);

export function validatePlan(value: unknown): PlanConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new BadRequestException("Thông tin phân ca không hợp lệ.");
  const c = value as PlanConfig;
  if (!["groups", "individual", "mobile"].includes(c.kind) || !["regular", "rotating"].includes(c.category) || !["weekly", "fixed", "cycle", "range"].includes(c.mode)) throw new BadRequestException("Kiểu phân ca không hợp lệ.");
  parseCalendarDate(c.from);
  if (c.to) { parseCalendarDate(c.to); if (c.to < c.from) throw new BadRequestException("Đến ngày phải từ ngày bắt đầu trở đi."); }
  if ((c.mode === "range" || c.kind === "mobile") && !c.to) throw new BadRequestException("Nhập ngày kết thúc.");
  if (c.kind === "mobile" && !["fixed", "range"].includes(c.mode)) throw new BadRequestException("Phân ca lưu động áp dụng theo ngày cố định hoặc khoảng ngày.");
  if (!Number.isInteger(c.cycle) || c.cycle < 1 || c.cycle > 31) throw new BadRequestException("Chu kỳ từ 1 đến 31 ngày.");
  if (c.mode === "range" && Date.parse(c.to!) - Date.parse(c.from) > 365 * 86400000) throw new BadRequestException("Mỗi bảng khoảng ngày tối đa 366 ngày.");
  if (!Array.isArray(c.conditions) || c.conditions.length > 20 || !Array.isArray(c.rows) || !c.rows.length || c.rows.length > 200) throw new BadRequestException("Số dòng/nhóm điều kiện không hợp lệ.");
  for (const group of c.conditions) {
    if (!Array.isArray(group) || group.length > 30) throw new BadRequestException("Nhóm điều kiện không hợp lệ.");
    for (const condition of group) {
      if (!condition || typeof condition !== "object" || !PLAN_FIELDS.includes(condition.field) || !PLAN_OPERATORS.includes(condition.operator) || !Array.isArray(condition.values) || condition.values.length > 500 || condition.values.some(v => typeof v !== "string" || v.length > 200)) throw new BadRequestException("Điều kiện đối tượng không hợp lệ.");
      const op = condition.operator;
      if (["in", "not_in", "eq", "neq", "contains", "before", "after", "between"].includes(op) && !condition.values.length) throw new BadRequestException("Nhập giá trị cho điều kiện áp dụng.");
      if (dateFields.has(condition.field) && ["eq", "neq", "before", "after", "between"].includes(op)) {
        condition.values.forEach(parseCalendarDate);
        if (op === "between" && (condition.values.length !== 2 || condition.values[0] > condition.values[1])) throw new BadRequestException("Khoảng ngày của điều kiện không hợp lệ.");
      }
    }
  }
  if (c.kind === "groups" && c.rows.length !== 1) throw new BadRequestException("Phân ca nhóm có một bảng ca chung.");
  let populated = 0;
  for (const row of c.rows) {
    if (!row || typeof row !== "object" || !Array.isArray(row.employeeIds) || row.employeeIds.length > 500 || row.employeeIds.some(v => typeof v !== "string")) throw new BadRequestException("Chọn nhân sự hợp lệ.");
    if (c.kind !== "groups" && !row.employeeIds.length) throw new BadRequestException("Chọn nhân sự cho từng dòng.");
    if (c.mode === "fixed") parseCalendarDate(row.date);
    if (c.kind === "mobile" && (!row.departmentId || !row.positionId || typeof row.autoAttendance !== "boolean")) throw new BadRequestException("Chọn phòng ban tới hỗ trợ và vị trí.");
    if (!row.slots || typeof row.slots !== "object" || Array.isArray(row.slots) || Object.keys(row.slots).length > 366) throw new BadRequestException("Bảng ca không hợp lệ.");
    for (const [key, shifts] of Object.entries(row.slots)) {
      if (!Array.isArray(shifts) || shifts.length > 10 || shifts.some(v => typeof v !== "string" || !v || v.length > 100) || new Set(shifts).size !== shifts.length) throw new BadRequestException("Các ca đã chọn không hợp lệ.");
      if (shifts.some(v => ["off", "cancel", "auto"].includes(v)) && shifts.length > 1) throw new BadRequestException("Nghỉ/Hủy ca/Tự động lấy ca không được chọn cùng ca làm việc.");
      if (c.mode === "weekly" && !["mon", "tue", "wed", "thu", "fri", "sat-odd", "sat-even", "sun"].includes(key)) throw new BadRequestException("Thứ phân ca không hợp lệ.");
      if (c.mode === "cycle" && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= c.cycle)) throw new BadRequestException("Ngày chu kỳ không hợp lệ.");
      if (c.mode === "range") { parseCalendarDate(key); if (key < c.from || key > c.to!) throw new BadRequestException("Ngày ngoài khoảng phân công."); }
      if (c.mode === "fixed" && key !== "fixed") throw new BadRequestException("Ngày cố định không hợp lệ.");
      if (shifts.length) populated++;
    }
  }
  if (!populated) throw new BadRequestException("Chọn ít nhất một ca.");
  if (!Array.isArray(c.fileIds) || c.fileIds.length > 20 || c.fileIds.some(id => typeof id !== "string")) throw new BadRequestException("Đính kèm không hợp lệ.");
  return c;
}

export function matchesCondition(person: PlanPerson, condition: PlanCondition, today: string, timeZone = "Asia/Ho_Chi_Minh"): boolean {
  const raw = person[condition.field]; const value = raw instanceof Date ? dateKey(raw, timeZone) : String(raw ?? "");
  const [first = "", last = ""] = condition.values;
  switch (condition.operator) {
    case "any": return true;
    case "empty": return !value;
    case "not_empty": return !!value;
    case "in": case "eq": return condition.values.includes(value);
    case "not_in": case "neq": return !condition.values.includes(value);
    case "contains": return value.toLocaleLowerCase("vi").includes(first.toLocaleLowerCase("vi"));
    case "before": return !!value && value < first;
    case "after": return !!value && value > first;
    case "between": return !!value && value >= first && value <= last;
    case "past": return !!value && value < today;
    case "today": return value === today;
    case "future": return value > today;
  }
  if (!dateFields.has(condition.field) || !value) return false;
  const [relative, unit] = condition.operator.split("_"); const offset = relative === "previous" ? -1 : relative === "next" ? 1 : 0;
  let from = today; let to = today;
  if (unit === "week") { from = addDays(today, 1 - isoWeekday(today) + offset * 7); to = addDays(from, 6); }
  if (unit === "month") { const d = new Date(`${today}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + offset, 1); from = d.toISOString().slice(0,10); d.setUTCMonth(d.getUTCMonth() + 1, 0); to = d.toISOString().slice(0,10); }
  if (unit === "year") { const year = Number(today.slice(0, 4)) + offset; from = `${year}-01-01`; to = `${year}-12-31`; }
  return value >= from && value <= to;
}

export function planDayFor(plans: StoredPlan[], person: PlanPerson, date: string, today: string, timeZone = "Asia/Ho_Chi_Minh"): (PlanDay & { updatedAt: Date }) | undefined {
  let found: (PlanDay & { updatedAt: Date }) | undefined;
  for (const plan of plans) {
    const c = plan.config as PlanConfig; const scope = plan.scope as { level: string; departmentIds?: string[]; employeeIds?: string[] };
    if (date < c.from || (c.to && date > c.to) || (person.startDate && date < dateKey(person.startDate, timeZone)) || (person.endDate && date > dateKey(person.endDate, timeZone))) continue;
    if (scope.level !== "company" && !scope.departmentIds?.includes(person.departmentId) && !scope.employeeIds?.includes(person.id)) continue;
    const groups = c.conditions.filter(g => g.length);
    if (groups.length && !groups.some(group => group.every(condition => matchesCondition(person, condition, today, timeZone)))) continue;
    for (const row of c.rows) {
      if (c.kind !== "groups" && !row.employeeIds.includes(person.id)) continue;
      const weekday = isoWeekday(date);
      const key = c.mode === "weekly" ? (weekday === 6 ? (Math.ceil(Number(date.slice(8)) / 7) % 2 ? "sat-odd" : "sat-even") : ["", "mon", "tue", "wed", "thu", "fri", "", "sun"][weekday]) : c.mode === "cycle" ? String(Math.round((Date.parse(date) - Date.parse(c.from)) / 86400000) % c.cycle) : c.mode === "range" ? date : "fixed";
      if (c.mode === "fixed" && row.date !== date) continue;
      const values = row.slots[key]; if (!values?.length) continue;
      if (found && found.updatedAt > plan.updatedAt) continue;
      const special = values.find(v => ["off", "cancel", "auto"].includes(v)) as "off" | "cancel" | "auto" | undefined;
      found = { shiftIds: special ? [] : values, kind: special ?? "shifts", title: plan.title, planId: plan.id, updatedAt: plan.updatedAt, departmentId: row.departmentId, departmentName: row.departmentName, positionId: row.positionId, positionName: row.positionName, autoAttendance: c.kind === "mobile" && row.autoAttendance === true };
    }
  }
  return found;
}

export function effectivePlanDay(plans: StoredPlan[], person: PlanPerson, date: string, today: string, assignment?: { updatedAt?: Date; createdAt?: Date } | null, timeZone = "Asia/Ho_Chi_Minh") {
  const day = planDayFor(plans, person, date, today, timeZone);
  return day && (!assignment || day.updatedAt > (assignment.updatedAt ?? assignment.createdAt ?? new Date(0))) ? day : undefined;
}

export const planPersonSelect = { id: true, code: true, fullName: true, departmentId: true, positionId: true, jobTitleId: true, managerId: true, attendanceCode: true, employeeType: true, status: true, startDate: true, officialStartDate: true, endDate: true } as const;

export function planScopeContains(outer: { level: string; departmentIds?: string[]; employeeIds?: string[] }, inner: { level: string; departmentIds?: string[]; employeeIds?: string[] }) {
  return outer.level === "company" || (inner.level !== "company" && (inner.departmentIds ?? []).every(id => outer.departmentIds?.includes(id)) && (inner.employeeIds ?? []).every(id => outer.employeeIds?.includes(id)));
}
