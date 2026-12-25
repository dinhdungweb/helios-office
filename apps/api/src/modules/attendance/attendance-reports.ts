import type { PunchPairingMode } from "@prisma/client";
import { matchRecordedOvertime, type RecordedPunch } from "./engine/request-overtime";
import { addDays, localDate, zonedInstant } from "./engine/zoned-time";

// AT-39: attendance reports as in 1Office Chấm công → Báo cáo. Pure builders over loaded rows so the
// figures can be tested without a database; the service loads data within the caller's scope.

export const ATTENDANCE_REPORTS = [
  { key: "leave", title: "Báo cáo đơn xin nghỉ", heading: "Báo cáo đơn xin nghỉ theo ngày", board: false, viewers: true },
  { key: "absence", title: "Báo cáo đơn vắng mặt", heading: "Báo cáo đơn vắng mặt theo ngày", board: false, viewers: true },
  { key: "overtime", title: "Báo cáo đơn làm thêm", heading: "Báo cáo đơn làm thêm theo ngày", board: false, viewers: true },
  { key: "late", title: "Báo cáo đi muộn", heading: "Báo cáo đi muộn theo ngày", board: true, viewers: true },
  { key: "early", title: "Báo cáo về sớm", heading: "Báo cáo đơn về sớm theo ngày", board: true, viewers: true },
  { key: "work-time", title: "Báo cáo chi tiết thời gian làm việc theo tháng", heading: "Báo cáo thời gian làm việc", board: true, viewers: true },
  { key: "department-hours", title: "Báo cáo giờ làm việc theo phòng ban", heading: "Báo cáo giờ làm việc theo ngày", board: true, viewers: true },
  { key: "summary", title: "Báo cáo tổng hợp", heading: "Báo cáo đơn tổng hợp", board: true, viewers: true },
  { key: "overtime-total", title: "Báo cáo tổng số giờ làm thêm", heading: "Báo cáo tổng số giờ làm thêm tháng", description: "Theo dõi tổng số giờ làm thêm", board: false, viewers: false, monthly: true },
  { key: "overtime-actual", title: "Báo cáo làm thêm thực tế", heading: "Báo cáo làm thêm thực tế", description: "Theo dõi làm thêm chốt vào/ra và số giờ làm thêm thực tế", board: false, viewers: true }
] as const;

export type AttendanceReportKey = (typeof ATTENDANCE_REPORTS)[number]["key"];
export const ATTENDANCE_REPORT_KEYS = ATTENDANCE_REPORTS.map((report) => report.key) as AttendanceReportKey[];

export function attendanceReportOf(key: string) {
  return ATTENDANCE_REPORTS.find((report) => report.key === key) ?? null;
}

export type ReportColumn = { key: string; label: string; group?: string; align?: "left" | "center" | "right" };
export type ReportCell = string | number | null;
export type ReportRow = { id: string; employeeId?: string; departmentId?: string; positionId?: string; group?: string; cells: Record<string, ReportCell> };
export type ReportPerson = { id: string; code: string; fullName: string; department: { id: string; name: string } | null; position: { id?: string; name: string } | null };

// Keep navigation outside cells. The workbook consumes only the displayed values.
function reportLinks(person: ReportPerson) {
  return { employeeId: person.id, departmentId: person.department?.id, positionId: person.position?.id };
}

export const PERSON_COLUMNS: ReportColumn[] = [
  { key: "code", label: "Mã nhân viên" },
  { key: "fullName", label: "Họ và tên" },
  { key: "department", label: "Phòng ban" },
  { key: "position", label: "Vị trí" }
];

export function personCells(person: ReportPerson): Record<string, ReportCell> {
  return { code: person.code, fullName: person.fullName, department: person.department?.name ?? null, position: person.position?.name ?? null };
}

// Hours with at most two decimals, null when nothing happened so the page shows "--" like 1Office.
export function hours(minutes: number): number | null {
  return minutes ? Math.round((minutes / 60) * 100) / 100 : null;
}

export function amount(value: number): number | null {
  return value ? Math.round(value * 100) / 100 : null;
}

const inRange = (date: string, from: string, to: string) => date >= from && date <= to;

// Leave: one row per person and month, one column per leave type, approved days inside the range.
export type LeaveSource = { employeeId: string; leaveType: string; leaveTypeName?:string; days: Array<{ date: string; units: number; minutes?: number }> };
export function leaveReport(people: ReportPerson[], requests: LeaveSource[], types: Array<{ code: string; name: string }>, from: string, to: string) {
  const byPerson = new Map(people.map((person) => [person.id, person]));
  const totals = new Map<string, { person: ReportPerson; month: string; values: Map<string, number> }>();
  const names=new Map(types.map(t=>[t.code,t.name]));
  for (const request of requests) {
    const person = byPerson.get(request.employeeId);
    if (!person) continue;
    for (const day of request.days) {
      // A short approved absence can round to zero leave units. Trial retains
      // the person/month row (dashes on screen, numeric zeros in Excel).
      if (!inRange(day.date, from, to) || !Number.isFinite(day.units)) continue;
      if (day.units === 0 && !(Number.isFinite(day.minutes) && (day.minutes ?? 0) > 0)) continue;
      const month = day.date.slice(0, 7);
      const key = `${person.id}:${month}`;
      const entry = totals.get(key) ?? { person, month, values: new Map<string, number>() };
      // Retired codes must survive in historical reports, only for scoped, in-period days.
      if(!names.has(request.leaveType))names.set(request.leaveType,request.leaveTypeName||request.leaveType);
      entry.values.set(request.leaveType, (entry.values.get(request.leaveType) ?? 0) + day.units);
      totals.set(key, entry);
    }
  }
  const categories=Array.from(names,([code,name])=>({code,name})).sort((a,b)=>a.name.localeCompare(b.name,"vi")||a.code.localeCompare(b.code));
  const columns: ReportColumn[] = [...PERSON_COLUMNS.slice(0, 2), { key: "month", label: "Tháng", align: "center" }, ...PERSON_COLUMNS.slice(2),
    ...categories.map((type) => ({ key: `type:${type.code}`, label: type.name, align: "center" as const }))];
  const rows: ReportRow[] = [...totals.values()]
    .sort((a, b) => a.person.code.localeCompare(b.person.code) || a.month.localeCompare(b.month))
    .map(({ person, month, values }) => ({
      id: `${person.id}:${month}`, ...reportLinks(person),
      cells: { ...personCells(person), month: Number(month.slice(5)), ...Object.fromEntries(categories.map((type) => [`type:${type.code}`, amount(values.get(type.code) ?? 0)])) }
    }));
  return { columns, rows };
}

// Absence: approved time away per person, one column per kind of absence, in hours.
export type AbsenceSource = { employeeId: string; kind: string; ranges: Array<{ date: string; minutes: number }> };
export function absenceReport(people: ReportPerson[], requests: AbsenceSource[], kinds: Array<{ key: string; label: string }>, from: string, to: string) {
  const byPerson = new Map(people.map((person) => [person.id, person]));
  const totals = new Map<string, Map<string, number>>();
  for (const request of requests) {
    if (!byPerson.has(request.employeeId)) continue;
    const minutes = request.ranges.filter((range) => inRange(range.date, from, to)).reduce((sum, range) => sum + range.minutes, 0);
    if (!minutes) continue;
    const values = totals.get(request.employeeId) ?? new Map<string, number>();
    values.set(request.kind, (values.get(request.kind) ?? 0) + minutes);
    totals.set(request.employeeId, values);
  }
  const columns: ReportColumn[] = [...PERSON_COLUMNS, ...kinds.map((kind) => ({ key: `kind:${kind.key}`, label: kind.label, align: "center" as const }))];
  const rows: ReportRow[] = people.filter((person) => totals.has(person.id)).map((person) => ({
    id: person.id, ...reportLinks(person),
    cells: { ...personCells(person), ...Object.fromEntries(kinds.map((kind) => {
      const minutes = totals.get(person.id)?.get(kind.key) ?? 0;
      const whole = Math.floor(minutes / 60);
      const rest = minutes % 60;
      return [`kind:${kind.key}`, minutes ? (whole ? whole + "h" : "") + (rest ? rest + "p" : "") : null];
    })) }
  }));
  return { columns, rows };
}

// Overtime requests: one row per approved overtime day, with the person's totals for the year.
type OvertimeWindow = { start: number; end: number };
export type OvertimeSource = {
  employeeId: string;
  compensatory: boolean;
  ranges: Array<{
    date: string; fromTime: string; toTime: string; minutes: number; kind: string;
    attendanceCloseRequested?: boolean;
    workWindows?: OvertimeWindow[];
    convert?: (windows: OvertimeWindow[], kind: string, fallback: number) => number;
  }>;
};
type ReportRange = OvertimeSource["ranges"][number];
function approvedMinutes(range: ReportRange) {
  if (!range.convert) return range.minutes;
  const start = clock(range.fromTime), end = clock(range.toTime);
  const windows = range.workWindows ?? [{ start, end: end <= start ? end + 1440 : end }];
  return range.convert(windows, range.kind, range.minutes);
}

export function overtimeRequestReport(people: ReportPerson[], requests: OvertimeSource[], from: string, to: string) {
  const byPerson = new Map(people.map((person) => [person.id, person]));
  const yearly = new Map<string, { work: number; leave: number }>();
  const lines: Array<{ person: ReportPerson; date: string; work: number; leave: number; annual: { work: number; leave: number } }> = [];
  for (const request of requests) {
    const person = byPerson.get(request.employeeId);
    if (!person) continue;
    for (const range of request.ranges) {
      const minutes = approvedMinutes(range);
      const key = person.id + ":" + range.date.slice(0, 4);
      const annual = yearly.get(key) ?? { work: 0, leave: 0 };
      const work = request.compensatory ? 0 : minutes;
      const leave = request.compensatory ? range.minutes : 0;
      annual.work += work;
      annual.leave += leave;
      yearly.set(key, annual);
      // Rows share this employee-year accumulator, including entries outside the displayed dates.
      if (inRange(range.date, from, to)) lines.push({ person, date: range.date, work, leave, annual });
    }
  }
  const columns: ReportColumn[] = [...PERSON_COLUMNS, { key: "date", label: "Ngày", align: "center" },
    { key: "hours", label: "Số giờ", align: "center" }, { key: "leaveHours", label: "Số giờ nghỉ bù", align: "center" },
    { key: "yearHours", label: "Số giờ", group: "Tổng trong năm", align: "center" }, { key: "yearLeaveHours", label: "Tổng số giờ nghỉ bù", group: "Tổng trong năm", align: "center" }];
  const rows: ReportRow[] = lines
    .sort((a, b) => a.person.code.localeCompare(b.person.code) || a.date.localeCompare(b.date))
    .map((line, index) => ({
      id: `${line.person.id}:${line.date}:${index}`, ...reportLinks(line.person),
      cells: { ...personCells(line.person), date: line.date, hours: hours(line.work), leaveHours: hours(line.leave),
        yearHours: hours(line.annual.work), yearLeaveHours: hours(line.annual.leave) }
    }));
  return { columns, rows };
}

export type DaySource = {
  reportedMinutes?:number; convertedMinutes?:number|null; lateFine?:number|null; earlyFine?:number|null;
  employeeId: string; date: string; recordedAt?: number; shift: string | null; checkIn: string | null; checkOut: string | null;
  workedMinutes: number; overtimeMinutes: number; lateMinutes: number; earlyMinutes: number; scheduledMinutes: number;
};

export type DayPenaltyKey = `CAL_${"FINE" | "WORKDAY"}_${"LATE" | "SOON" | "LEAVE_NOREASON" | "NO_CHECKINOUT"}`;

export function dailyFine(values: Record<string, unknown>, key: DayPenaltyKey): number | null {
  const day = "DATES!" + key;
  // An explicit day formula can override or aggregate shift formulas.
  // Never add both levels or mask a failed daily calculation.
  if (Object.hasOwn(values, day)) {
    const amount = values[day];
    return typeof amount === "number" && Number.isFinite(amount) ? amount : null;
  }
  const shifts = values["SHIFTS!" + key];
  if (typeof shifts === "number") return Number.isFinite(shifts) ? shifts : null;
  // The board serializes multiple values for one day with a pipe separator.
  if (typeof shifts !== "string" || !shifts.includes("|")) return null;
  const amounts = shifts.split("|").map(part => part.trim() ? Number(part) : NaN);
  return amounts.every(Number.isFinite) ? amounts.reduce((sum, amount) => sum + amount, 0) : null;
}

function punctualityDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h}h`, m && `${m}p`].filter(Boolean).join(" ");
}

// Late or early arrivals: one row per day with minutes over the allowed threshold.
export function punctualityReport(people: ReportPerson[], days: DaySource[], field: "lateMinutes" | "earlyMinutes") {
  const byPerson = new Map(people.map((person) => [person.id, person]));
  const order = new Map(people.map((person, index) => [person.id, index]));
  const label = field === "lateMinutes" ? "Thời gian đi muộn" : "Thời gian về sớm";
  const columns: ReportColumn[] = [{ key: "code", label: "Mã NV" }, ...PERSON_COLUMNS.slice(1), { key: "shift", label: "Ca làm việc" },
    { key: "date", label: "Ngày", align: "center" }, { key: "checkIn", label: "Giờ vào", align: "center" }, { key: "checkOut", label: "Giờ về", align: "center" },
    { key: "minutes", label, align: "center" }, {key:"fine",label:field==="lateMinutes"?"Phạt đi muộn":"Phạt về sớm",align:"right"}];
  const rows: ReportRow[] = days
    .filter((day) => day[field] > 0 && byPerson.has(day.employeeId))
    .sort((a, b) => order.get(a.employeeId)! - order.get(b.employeeId)! || (a.recordedAt ?? 0) - (b.recordedAt ?? 0) || a.date.localeCompare(b.date))
    .map((day) => {
      const person = byPerson.get(day.employeeId)!;
      return {
        id: `${day.employeeId}:${day.date}`,
        ...reportLinks(person),
        cells: {
          ...personCells(person), shift: day.shift, date: day.date, checkIn: day.checkIn, checkOut: day.checkOut,
          minutes: punctualityDuration(day[field]), fine: (field === "lateMinutes" ? day.lateFine : day.earlyFine) ?? null
        }
      };
    });
  return { columns, rows };
}

type TimeTotals = { reported:number; converted:number|null; worked: number; overtime: number; late: number; early: number; scheduled: number };
const emptyTotals = (): TimeTotals => ({ reported:0, converted:0, worked: 0, overtime: 0, late: 0, early: 0, scheduled: 0 });
function addDay(totals: TimeTotals, day: DaySource) {
  totals.reported += day.reportedMinutes ?? day.workedMinutes + day.overtimeMinutes;
  totals.worked += day.workedMinutes;
  totals.overtime += day.overtimeMinutes;
  if(day.overtimeMinutes>0) totals.converted=totals.converted===null||day.convertedMinutes==null?null:totals.converted+day.convertedMinutes;
  totals.late += day.lateMinutes;
  totals.early += day.earlyMinutes;
  totals.scheduled += day.scheduledMinutes;
}
const TIME_COLUMNS: ReportColumn[] = [
  { key: "worked", label: "Giờ làm ca thực tế", align: "center" },
  { key: "overtime", label: "Giờ làm thêm thực tế", align: "center" },
  { key: "converted", label: "Giờ làm thêm quy đổi", align: "center" },
  { key: "late", label: "Số phút đi muộn", align: "center" },
  { key: "early", label: "Số phút về sớm", align: "center" },
  { key: "total", label: "Tổng giờ làm thực tế", align: "center" },
  { key: "scheduled", label: "Giờ làm việc theo phân ca", align: "center" },
  { key: "productivity", label: "Năng suất lao động", align: "center" }
];
function timeCells(totals: TimeTotals, fromTemplate = false): Record<string, ReportCell> {
  const workHours = (minutes: number) => fromTemplate && minutes
    ? Math.round(minutes / 60 * 10000) / 10000 : hours(minutes);
  const total = totals.reported;
  return {
    worked: workHours(totals.worked), overtime: hours(totals.overtime), converted:totals.converted===null?null:hours(totals.converted), late: totals.late || null, early: totals.early || null,
    total: workHours(total), scheduled: hours(totals.scheduled),
    productivity: totals.scheduled && total ? `${Math.round((total / totals.scheduled) * 1000) / 10}%` : null
  };
}

// Working time per person over the range (every person in scope, "--" when nothing was recorded).
export function workTimeReport(people: ReportPerson[], days: DaySource[]) {
  const totals = new Map(people.map((person) => [person.id, emptyTotals()]));
  const templatePeople = new Set<string>();
  for (const day of days) {
    const entry = totals.get(day.employeeId);
    if (!entry) continue;
    if (day.reportedMinutes != null) templatePeople.add(day.employeeId);
    // Trial 553 does not use the duration of a worked shift as planned
    // hours in the template report. Preserve independent schedule data.
    addDay(entry, day.reportedMinutes != null ? { ...day, scheduledMinutes: 0 } : day);
  }
  const columns: ReportColumn[] = [PERSON_COLUMNS[1], PERSON_COLUMNS[2], ...TIME_COLUMNS];
  const rows: ReportRow[] = people.map((person) => ({ id: person.id, employeeId: person.id, departmentId: person.department?.id, cells: { fullName: person.fullName, department: person.department?.name ?? null, ...timeCells(totals.get(person.id)!, templatePeople.has(person.id)) } }));
  return { columns, rows };
}

// The same figures summed per department, with the number of people counted.
export function departmentHoursReport(people: ReportPerson[], days: DaySource[]) {
  const departmentOf = new Map(people.map((person) => [person.id, person.department]));
  const groups = new Map<string, { name: string; people: number; totals: TimeTotals }>();
  for (const person of people) {
    const id = person.department?.id ?? "none";
    const entry = groups.get(id) ?? { name: person.department?.name ?? "Chưa có phòng ban", people: 0, totals: emptyTotals() };
    entry.people += 1;
    groups.set(id, entry);
  }
  for (const day of days) {
    const department = departmentOf.get(day.employeeId);
    const entry = groups.get(department?.id ?? "none");
    if (entry) addDay(entry.totals, day);
  }
  const columns: ReportColumn[] = [{ key: "department", label: "Phòng ban" }, { key: "people", label: "Số nhân sự", align: "center" }, ...TIME_COLUMNS];
  const rows: ReportRow[] = [...groups.entries()].sort((a, b) => a[1].name.localeCompare(b[1].name, "vi"))
    .map(([id, entry]) => ({ id, cells: { department: entry.name, people: entry.people, ...timeCells(entry.totals) } }));
  return { columns, rows };
}

// Late and early counts and minutes per person; people without any are left out like 1Office.
export function summaryReport(people: ReportPerson[], days: DaySource[]) {
  const totals = new Map<string, { lateCount: number; late: number; earlyCount: number; early: number; lateFine:number|null; earlyFine:number|null }>();
  for (const day of days) {
    if (!day.lateMinutes && !day.earlyMinutes) continue;
    const entry = totals.get(day.employeeId) ?? { lateCount: 0, late: 0, earlyCount: 0, early: 0,lateFine:0,earlyFine:0 };
    if(day.lateMinutes)entry.lateFine=day.lateFine==null||entry.lateFine===null?null:entry.lateFine+day.lateFine;
    if(day.earlyMinutes)entry.earlyFine=day.earlyFine==null||entry.earlyFine===null?null:entry.earlyFine+day.earlyFine;
    if (day.lateMinutes) { entry.lateCount += 1; entry.late += day.lateMinutes; }
    if (day.earlyMinutes) { entry.earlyCount += 1; entry.early += day.earlyMinutes; }
    totals.set(day.employeeId, entry);
  }
  const columns: ReportColumn[] = [{ key: "code", label: "Mã NV" }, ...PERSON_COLUMNS.slice(1),
    { key: "lateCount", label: "Số lần đi muộn", align: "center" }, { key: "late", label: "Số phút đi muộn", align: "center" },
    { key: "earlyCount", label: "Số lần về sớm", align: "center" }, { key: "early", label: "Số phút về sớm", align: "center" },
    {key:"lateFine",label:"Phạt đi muộn",align:"right"},{key:"earlyFine",label:"Phạt về sớm",align:"right"}];
  const rows: ReportRow[] = people.filter((person) => totals.has(person.id)).map((person) => {
    const entry = totals.get(person.id)!;
    return { id: person.id, ...reportLinks(person), cells: { ...personCells(person), lateCount: entry.lateCount || null, late: entry.late ? punctualityDuration(entry.late) : null, earlyCount: entry.earlyCount || null, early: entry.early ? punctualityDuration(entry.early) : null, lateFine:entry.lateCount?entry.lateFine:null,earlyFine:entry.earlyCount?entry.earlyFine:null } };
  });
  return { columns, rows };
}

// Monthly overtime totals per person, split by the kind of day and by compensatory leave, grouped by department.
export function overtimeTotalReport(people: ReportPerson[], days: DaySource[], requests: OvertimeSource[], month: string) {
  const work = new Map(people.map((person) => [person.id, { scheduled: 0, worked: 0 }]));
  const converted = new Map<string, { raw: number; minutes: number }>();
  const overtime = new Map<string, { weekday: number; dayOff: number; holiday: number; leave: number }>();
  for (const request of requests) {
    for (const range of request.ranges) {
      if (!range.date.startsWith(month) || !work.has(request.employeeId)) continue;
      const entry = overtime.get(request.employeeId) ?? { weekday: 0, dayOff: 0, holiday: 0, leave: 0 };
      const minutes = approvedMinutes(range);
      if (range.convert) {
        const key = request.employeeId + ":" + range.date;
        const sum = converted.get(key) ?? { raw: 0, minutes: 0 };
        sum.raw += range.minutes;
        sum.minutes += minutes;
        converted.set(key, sum);
      }
      if (request.compensatory) entry.leave += range.minutes;
      else if (range.kind === "holiday") entry.holiday += minutes;
      else if (range.kind === "day_off") entry.dayOff += minutes;
      else entry.weekday += minutes;
      overtime.set(request.employeeId, entry);
    }
  }
  for (const day of days) {
    const entry = work.get(day.employeeId);
    if (!entry) continue;
    entry.scheduled += day.scheduledMinutes;
    // Never add unworked, unapproved or partially punched time to a recorded day.
    const sum = converted.get(day.employeeId + ":" + day.date);
    const paid = sum && day.overtimeMinutes === sum.raw ? sum.minutes : day.overtimeMinutes;
    entry.worked += day.workedMinutes + paid;
  }
  const group = `Tháng ${Number(month.slice(5))}`;
  const columns: ReportColumn[] = [{ key: "code", label: "Mã nhân viên" }, { key: "fullName", label: "Họ và tên" }, { key: "department", label: "Phòng ban" },
    { key: "scheduled", label: "Tổng số giờ làm theo quy định (theo tháng)", group, align: "center" },
    { key: "dayOff", label: "Số giờ làm thêm ngày nghỉ tuần", group, align: "center" },
    { key: "holiday", label: "Số giờ làm thêm ngày nghỉ lễ", group, align: "center" },
    { key: "weekday", label: "Số giờ làm thêm ngày nghỉ thường", group, align: "center" },
    { key: "leave", label: "Số giờ làm thêm (nghỉ bù)", group, align: "center" },
    { key: "worked", label: "Tổng số giờ làm việc trong tháng", group, align: "center" },
    { key: "overtime", label: "Tổng số giờ làm thêm trong tháng", group, align: "center" }];
  // Preserve the database order, including collation and ties, across page boundaries.
  const rows: ReportRow[] = people.map((person) => {
    const ot = overtime.get(person.id) ?? { weekday: 0, dayOff: 0, holiday: 0, leave: 0 };
    const done = work.get(person.id)!;
    return { id: person.id, group: person.department?.name ?? "Chưa có phòng ban", cells: { code: person.code, fullName: person.fullName, department: person.department?.name ?? null,
      scheduled: hours(done.scheduled), dayOff: hours(ot.dayOff), holiday: hours(ot.holiday), weekday: hours(ot.weekday), leave: hours(ot.leave),
      worked: hours(done.worked), overtime: hours(ot.weekday + ot.dayOff + ot.holiday + ot.leave) } };
  });
  return { columns, rows };
}

// Use raw minutes for Tổng năm, so rounding monthly cells never changes the year.
export function overtimePeriodReport(people:ReportPerson[], days:DaySource[], requests:OvertimeSource[], from:string, to:string){
  const year=from.slice(0,4);
  const first=Number(from.slice(5,7)),last=Number(to.slice(5,7));
  if(first===last)return overtimeTotalReport(people,days,requests,from.slice(0,7));
  const periods=Array.from({length:last-first+1},(_,i)=>year+"-"+String(first+i).padStart(2,"0"));
  if(periods.length===12)periods.push(year);
  const columns:ReportColumn[]=[];
  const rows:ReportRow[]=people.map(p=>({id:p.id,group:p.department?.name??"Chưa có phòng ban",cells:{code:p.code,fullName:p.fullName,department:p.department?.name??null}}));
  for(const period of periods){
    const part=overtimeTotalReport(people,days.filter(d=>d.date.startsWith(period)),requests,period);
    if(!columns.length)columns.push(...part.columns.slice(0,3));
    for(const column of part.columns.slice(3)){
      const key=period+":"+column.key;
      columns.push({...column,key,group:period===year?"Tổng năm":column.group});
      part.rows.forEach((row,i)=>{ rows[i].cells[key]=row.cells[column.key]; });
    }
  }
  return {columns,rows};
}

const clock = (value: string) => { const [h, m] = value.split(":").map(Number); return h * 60 + m; };
const label = (minute: number) => `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

export type OvernightRecords = {
  byDay: Map<string, RecordedPunch[]>;
  pairing: PunchPairingMode;
  timeZone: string;
};

export function needsOvernightRecords(request: OvertimeSource, range: ReportRange) {
  return request.compensatory && range.attendanceCloseRequested === true && clock(range.toTime) <= clock(range.fromTime);
}

function overnightLeaveActual(employeeId: string, range: ReportRange, windows: OvertimeWindow[], records: OvernightRecords) {
  const { timeZone, pairing, byDay } = records;
  const date = range.date;
  const punches = [...(byDay.get(`${employeeId}:${date}`) ?? []),
    ...(byDay.get(`${employeeId}:${addDays(date, 1)}`) ?? [])];
  let minutes = 0, first = Infinity, last = -Infinity;
  for (const part of windows) {
    const start = zonedInstant(date, part.start, timeZone), end = zonedInstant(date, part.end, timeZone);
    const until = zonedInstant(addDays(localDate(end, timeZone), 1), 0, timeZone);
    const match = matchRecordedOvertime({ start, end }, punches.filter(p => +p.time < until), pairing, timeZone);
    if (!match) continue;
    first = Math.min(first, match.first);
    last = Math.max(last, match.last);
    for (const span of match.spans) minutes += Math.round((span.end - span.start) / 60000);
  }
  if (!minutes) return { minutes, actual: null };
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const day = localDate(last, timeZone);
  const suffix = day === date ? "" : ` ${day.slice(8)}/${day.slice(5, 7)}`;
  return { minutes, actual: `${time.format(first)} - ${time.format(last)}${suffix}` };
}

// Approved overtime against the punches of that day: the part of the window actually worked.
export function overtimeActualReport(people: ReportPerson[], requests: OvertimeSource[], punches: Map<string, { checkIn: number | null; checkOut: number | null }>, from: string, to: string, records?: OvernightRecords) {
  const byPerson = new Map(people.map((person) => [person.id, person]));
  const lines: Array<{ person: ReportPerson; date: string; window: string; actual: string | null; minutes: number }> = [];
  for (const request of requests) {
    const person = byPerson.get(request.employeeId);
    if (!person) continue;
    for (const range of request.ranges) {
      if (!inRange(range.date, from, to)) continue;
      const start = clock(range.fromTime);
      let end = clock(range.toTime);
      if (end <= start) end += 1440;
      const punch = punches.get(`${person.id}:${range.date}`);
      let actual: string | null = null;
      let minutes = 0;
      if (range.attendanceCloseRequested === false) {
        // The approval already deducts any configured overtime breaks.
        minutes = approvedMinutes(range);
        if (range.minutes > 0) actual = `${range.fromTime} - ${range.toTime}`;
      } else if (records && needsOvernightRecords(request, range)) {
        ({ minutes, actual } = overnightLeaveActual(person.id, range, range.workWindows ?? [{ start, end }], records));
      } else if (punch?.checkIn != null && punch.checkOut != null) {
        const inAt = Math.max(start, punch.checkIn);
        const outAt = Math.min(end, punch.checkOut);
        const windows = range.workWindows ?? [{ start, end }];
        const clipped = windows.map(part => ({
          start: Math.max(inAt, part.start), end: Math.min(outAt, part.end),
        })).filter(part => part.end > part.start);
        const net = clipped.reduce((sum, part) => sum + part.end - part.start, 0);
        minutes = range.convert?.(clipped, range.kind, net) ?? net;
        if (net > 0) actual = `${label(inAt)} - ${label(outAt)}`;
      }
      lines.push({ person, date: range.date, window: `${range.fromTime} - ${range.toTime}`, actual, minutes });
    }
  }
  const columns: ReportColumn[] = [...PERSON_COLUMNS, { key: "date", label: "Ngày làm thêm", align: "center" }, { key: "window", label: "Khoảng thời gian làm thêm", align: "center" },
    { key: "actual", label: "Chốt vào, ra", align: "center" }, { key: "hours", label: "Số giờ làm thêm", align: "center" }, { key: "status", label: "Trạng thái làm thêm", align: "center" }];
  const rows: ReportRow[] = lines
    .sort((a, b) => a.person.code.localeCompare(b.person.code) || a.date.localeCompare(b.date))
    .map((line, index) => ({ id: `${line.person.id}:${line.date}:${index}`, ...reportLinks(line.person), cells: { ...personCells(line.person), date: line.date, window: line.window, actual: line.actual, hours: hours(line.minutes), status: line.minutes ? "Có" : "Không" } }));
  return { columns, rows };
}

// An empty list is not a grant for a department or personal reader (Trial QA 13155).
// Preserve the company reader default only when there are no explicit restrictions.
export function canOpenReport(viewerIds: readonly string[], employeeId: string | null | undefined, manager: boolean, memberships: readonly string[] = [], companyReader = false) {
  return manager || (companyReader && viewerIds.length === 0) || (!!employeeId && (viewerIds.includes(employeeId) || memberships.some(group => viewerIds.includes(group))));
}
