import { compileTemplateFormulas, evaluateTemplateFormulas } from "./attendance-template-formulas";
import {
  absenceReport, attendanceReportOf, dailyFine, canOpenReport, departmentHoursReport, leaveReport, overtimeActualReport, overtimeRequestReport,
  overtimePeriodReport, overtimeTotalReport, punctualityReport, summaryReport, workTimeReport, type DaySource, type ReportPerson
} from "./attendance-reports";

const sales = { id: "d-sales", name: "Kinh doanh" };
const hr = { id: "d-hr", name: "Nhân sự" };
const people: ReportPerson[] = [
  { id: "a", code: "NV01", fullName: "An", department: sales, position: { name: "Sales" } },
  { id: "b", code: "NV02", fullName: "Bình", department: sales, position: null },
  { id: "c", code: "NV03", fullName: "Chi", department: hr, position: null }
];
const day = (patch: Partial<DaySource>): DaySource => ({
  employeeId: "a", date: "2026-12-01", shift: "HC - Hành chính", checkIn: "08:10", checkOut: "17:00",
  workedMinutes: 470, overtimeMinutes: 0, lateMinutes: 0, earlyMinutes: 0, scheduledMinutes: 480, ...patch
});

describe("attendance reports (AT-39)", () => {
  it("knows the ten 1Office reports", () => {
    expect(attendanceReportOf("overtime-total")?.title).toBe("Báo cáo tổng số giờ làm thêm");
    expect(attendanceReportOf("early")?.heading).toBe("Báo cáo đơn về sớm theo ngày");
    expect(attendanceReportOf("summary")?.heading).toBe("Báo cáo đơn tổng hợp");
    expect(attendanceReportOf("unknown")).toBeNull();
  });

  it("sums approved leave days per type inside the range, one row per person and month", () => {
    const result = leaveReport(people, [
      { employeeId: "a", leaveType: "annual", days: [{ date: "2026-11-30", units: 1 }, { date: "2026-12-01", units: 1 }, { date: "2026-12-02", units: 0.5 }] },
      { employeeId: "a", leaveType: "sick", days: [{ date: "2026-12-03", units: 1 }] },
      { employeeId: "zz", leaveType: "annual", days: [{ date: "2026-12-01", units: 1 }] }
    ], [{ code: "annual", name: "Nghỉ phép năm" }, { code: "sick", name: "Nghỉ ốm" }], "2026-12-01", "2026-12-10");
    expect(result.columns.map((column) => column.label)).toEqual(["Mã nhân viên", "Họ và tên", "Tháng", "Phòng ban", "Vị trí", "Nghỉ ốm", "Nghỉ phép năm"]);
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].cells).toMatchObject({ code: "NV01", month: 12, "type:annual": 1.5, "type:sick": 1 });
  });

  it("keeps retired leave categories and blank codes only for approved days in scope",()=>{
    const days=[{date:"2026-12-03",units:0.5}];
    const result=leaveReport(people,[
      {employeeId:"a",leaveType:"old",leaveTypeName:"Đã ngừng",days},
      {employeeId:"a",leaveType:"old",days},
      {employeeId:"a",leaveType:"",days},
      {employeeId:"zz",leaveType:"private",days},
      {employeeId:"a",leaveType:"other",days:[{date:"2026-11-30",units:1}]}
    ],[{code:"annual",name:"Phép năm"}],"2026-12-01","2026-12-16");
    expect(result.columns.slice(5).map(c=>c.label)).toEqual(["","Đã ngừng","Phép năm"]);
    expect(result.rows[0].cells).toMatchObject({"type:old":1,"type:":0.5});
  });

  it("reports absence hours per kind and skips people without any", () => {
    const result = absenceReport(people, [{ employeeId: "b", kind: "company", ranges: [{ date: "2026-12-02", minutes: 180 }, { date: "2027-01-02", minutes: 60 }] }],
      [{ key: "company", label: "Việc công ty" }, { key: "personal", label: "Việc riêng" }], "2026-12-01", "2026-12-31");
    expect(result.rows.map((row) => row.cells["kind:company"])).toEqual(["3h"]);
    expect(result.rows[0].cells["kind:personal"]).toBeNull();
  });

  it("lists overtime days with paid and compensatory hours and the year's totals", () => {
    const result = overtimeRequestReport(people, [
      { employeeId: "a", compensatory: true, ranges: [{ date: "2026-12-01", fromTime: "18:00", toTime: "19:30", minutes: 90, kind: "weekday" }] },
      { employeeId: "a", compensatory: false, ranges: [{ date: "2026-06-01", fromTime: "18:00", toTime: "20:00", minutes: 120, kind: "weekday" }] }
    ], "2026-12-01", "2026-12-10");
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0].cells).toMatchObject({ date: "2026-12-01", hours: null, leaveHours: 1.5, yearHours: 2, yearLeaveHours: 1.5 });
  });

  it("calculates both hidden Trial 42 shift penalties above 15 minutes", () => {
    const formulas = compileTemplateFormulas(["LATE", "SOON"].map(kind => ({
      scope: "SHIFTS", kind: "formula", key: "CAL_FINE_" + kind, label: kind,
      result: "number", expression: "=IF(" + kind + "_MINUTE>15,5000,0)",
      personal: false, company: false, description: ""
    })));
    const dates = ["2026-08-21", "2026-08-22", "2026-08-23"];
    const input = [15, 16, 120].map((minutes, i) => ({
      date: dates[i], source: {
        shiftId: "qa", workedMinutes: 420, workUnits: 0.8, paidLeaveUnits: 0,
        lateMinutes: i === 2 ? 0 : minutes, earlyMinutes: minutes, status: "late_and_early",
        overtimeMinutes: 0, flags: [], policySnapshot: null
      }
    }));
    const calculated = evaluateTemplateFormulas(formulas, input, dates);
    expect(calculated.issues).toEqual([]);
    expect(calculated.days.map(d => dailyFine(d.columns, "CAL_FINE_LATE"))).toEqual([0, 5000, 0]);
    expect(calculated.days.map(d => dailyFine(d.columns, "CAL_FINE_SOON"))).toEqual([0, 5000, 5000]);
  });

  it("reads Trial 42 fines once and keeps missing results distinct from zero", () => {
    const shift = { "SHIFTS!CAL_FINE_SOON": 5000 };
    expect(dailyFine(shift, "CAL_FINE_SOON")).toBe(5000);
    const earlyFine = dailyFine(shift, "CAL_FINE_SOON");
    const summary = summaryReport(people, [day({ earlyMinutes: 120, earlyFine })]);
    expect(summary.rows[0].cells).toMatchObject({ earlyCount: 1, early: "2h", earlyFine: 5000, lateCount: null, lateFine: null });
    expect(dailyFine({ ...shift, "DATES!CAL_FINE_SOON": 0 }, "CAL_FINE_SOON")).toBe(0);
    expect(dailyFine({ ...shift, "DATES!CAL_FINE_SOON": null }, "CAL_FINE_SOON")).toBeNull();
    expect(dailyFine({ "SHIFTS!CAL_FINE_LATE": "5000 | 0 | 5000" }, "CAL_FINE_LATE")).toBe(10000);
    expect(dailyFine({ "SHIFTS!CAL_FINE_LATE": "5000 | " }, "CAL_FINE_LATE")).toBeNull();
    expect(dailyFine({ "MONTH!CAL_FINE_LATE": 10000 }, "CAL_FINE_LATE")).toBeNull();
  });

  it("groups Trial rows by employee and displays elapsed hours and minutes", () => {
    const rows = punctualityReport(people, [
      day({ employeeId:"b", lateMinutes: 560, date: "2026-10-01" }),
      day({ lateMinutes: 60, date: "2026-10-17" }),
      day({ lateMinutes: 2, date: "2026-10-02", checkIn: "07:32:05", lateFine: 0 }),
    ], "lateMinutes").rows;
    expect(rows.map(r => r.cells.minutes)).toEqual(["2p", "1h", "9h 20p"]);
    expect(rows[0].cells).toMatchObject({ checkIn: "07:32:05", fine: 0 });
  });

  it("AT-39 keeps dates in source order per person with a stable date tie-break", () => {
    const rows = punctualityReport(people, [
      day({ date: "2026-10-07", shift: "C2", recordedAt: 2, lateMinutes: 1 }),
      day({ date: "2026-10-30", shift: "C2", recordedAt: 1, lateMinutes: 2 })
    ], "lateMinutes").rows;
    expect(rows.map(r => [r.cells.shift,r.cells.date])).toEqual([["C2","2026-10-30"],["C2","2026-10-07"]]);
  });

  it("lists late and early days with punches and minutes", () => {
    const days = [day({ lateMinutes: 10 }), day({ employeeId: "b", earlyMinutes: 15, date: "2026-12-02" }), day({ employeeId: "c" })];
    expect(punctualityReport(people, days, "lateMinutes").rows.map((row) => [row.cells.code, row.cells.minutes, row.cells.checkIn])).toEqual([["NV01", "10p", "08:10"]]);
    expect(punctualityReport(people, days, "earlyMinutes").rows.map((row) => row.cells.code)).toEqual(["NV02"]);
    expect(summaryReport(people, days).rows.map((row) => [row.cells.code, row.cells.lateCount, row.cells.earlyCount])).toEqual([["NV01", 1, null], ["NV02", null, 1]]);
  });

  it("AT-39 Trial 553 retains four decimal hours and leaves unsupported planned totals blank", () => {
    const recorded = day({ workedMinutes: 250, reportedMinutes: 250, lateMinutes: 9, earlyMinutes: 11 });
    const report = workTimeReport(people, [recorded]);
    expect(report.rows.find(r => r.employeeId === "a")?.cells).toMatchObject({
      worked: 4.1667, total: 4.1667, late: 9, early: 11, scheduled: null, productivity: null,
    });
  });

  it("totals working time per person and per department with productivity", () => {
    const days = [day({ overtimeMinutes: 60 }), day({ date: "2026-12-02", workedMinutes: 480 }), day({ employeeId: "c", workedMinutes: 240, scheduledMinutes: 480 })];
    const person = workTimeReport(people, days).rows;
    expect(person.find((row) => row.id === "a")?.cells).toMatchObject({ worked: 15.83, overtime: 1, total: 16.83, scheduled: 16, productivity: "105.2%" });
    expect(person.find((row) => row.id === "b")?.cells.worked).toBeNull();
    const departments = departmentHoursReport(people, days).rows;
    expect(departments.map((row) => [row.cells.department, row.cells.people, row.cells.productivity])).toEqual([["Kinh doanh", 2, "105.2%"], ["Nhân sự", 1, "50%"]]);
  });

  it("splits monthly overtime by kind of day and compensatory leave, grouped by department", () => {
    const result = overtimeTotalReport(people, [day({})], [
      { employeeId: "a", compensatory: false, ranges: [{ date: "2026-12-05", fromTime: "08:00", toTime: "12:00", minutes: 240, kind: "day_off" }, { date: "2026-12-02", fromTime: "18:00", toTime: "19:00", minutes: 60, kind: "weekday" }] },
      { employeeId: "a", compensatory: true, ranges: [{ date: "2026-12-25", fromTime: "08:00", toTime: "10:00", minutes: 120, kind: "holiday" }] },
      { employeeId: "a", compensatory: false, ranges: [{ date: "2026-11-30", fromTime: "18:00", toTime: "19:00", minutes: 60, kind: "weekday" }] }
    ], "2026-12");
    const row = result.rows.find((item) => item.id === "a")!;
    expect(row.group).toBe("Kinh doanh");
    expect(row.cells).toMatchObject({ dayOff: 4, weekday: 1, holiday: null, leave: 2, overtime: 7, scheduled: 8 });
    expect(result.rows.map((item) => item.group)).toEqual(["Kinh doanh", "Kinh doanh", "Nhân sự"]);
  });

  it("AT-39 includes overtime in worked hours and keeps annual totals separate from quarter groups", () => {
    const monthly = [4, 40, 40, 40, 40, 42].map((hours, index) => day({
      date: "2026-" + String(index + 7).padStart(2, "0") + "-01",
      workedMinutes: index === 5 ? 480 : 0, overtimeMinutes: hours * 60
    }));
    const requests = [{ employeeId: "a", compensatory: false, ranges: monthly.map(d => ({
      date: d.date, minutes: d.overtimeMinutes, fromTime: "17:00", toTime: "21:00", kind: "weekday" as const
    })) }];
    const year = overtimePeriodReport(people, monthly, requests, "2026-01-01", "2026-12-31");
    expect(year.columns).toHaveLength(94);
    expect(year.rows[0].cells).toMatchObject({ "2026-12:worked": 50, "2026-12:overtime": 42, "2026:worked": 214, "2026:overtime": 206 });
    const quarter = overtimePeriodReport(people, monthly, requests, "2026-10-01", "2026-12-31");
    expect(quarter.columns).toHaveLength(24);
    expect(quarter.rows[0].cells).not.toHaveProperty("2026:worked");
  });

  it("AT-39 never presents incomplete fines as a total or drops a known zero", () => {
    const both = day({ lateMinutes: 10, earlyMinutes: 3, lateFine: 20000, earlyFine: 0 });
    expect(summaryReport(people, [both]).rows[0].cells).toMatchObject({ lateFine: 20000, earlyFine: 0 });
    expect(summaryReport(people, [both, day({ date: "2026-12-02", lateMinutes: 5 })]).rows[0].cells).toMatchObject({ lateFine: null, earlyFine: 0 });
  });

  it("honors no-punch approval 544, preserves deductions, and intersects required punches with net windows", () => {
    const date = "2026-12-10";
    const range = {date, fromTime:"18:00", toTime:"23:00", minutes:300, kind:"weekday"};
    const withBreak = {...range, minutes:270, workWindows:[{start:1080,end:1200},{start:1230,end:1380}]};
    const data = overtimeActualReport(people, [
      {employeeId:"a", compensatory:false, ranges:[{...range,attendanceCloseRequested:false}]},
      {employeeId:"b", compensatory:true, ranges:[{...withBreak,attendanceCloseRequested:false}]},
      {employeeId:"c", compensatory:false, ranges:[{...withBreak,attendanceCloseRequested:true}]},
    ], new Map([["c:"+date,{checkIn:1140,checkOut:1320}]]), date, date);
    expect(data.rows.map(r=>[r.cells.hours,r.cells.actual])).toEqual([
      [5,"18:00 - 23:00"], [4.5,"18:00 - 23:00"], [2.5,"19:00 - 22:00"]
    ]);
  });
  it("measures overtime actually worked inside the approved window, past midnight included", () => {
    const punches = new Map([["a:2026-12-01", { checkIn: 17 * 60 + 50, checkOut: 19 * 60 }], ["b:2026-12-01", { checkIn: 22 * 60, checkOut: 25 * 60 }]]);
    const result = overtimeActualReport(people, [
      { employeeId: "a", compensatory: false, ranges: [{ date: "2026-12-01", fromTime: "18:00", toTime: "20:00", minutes: 120, kind: "weekday" }] },
      { employeeId: "b", compensatory: false, ranges: [{ date: "2026-12-01", fromTime: "23:00", toTime: "02:00", minutes: 180, kind: "weekday" }] },
      { employeeId: "c", compensatory: false, ranges: [{ date: "2026-12-01", fromTime: "18:00", toTime: "20:00", minutes: 120, kind: "weekday" }] }
    ], punches, "2026-12-01", "2026-12-31");
    expect(result.rows.map((row) => [row.cells.code, row.cells.actual, row.cells.hours, row.cells.status])).toEqual([
      ["NV01", "18:00 - 19:00", 1, "Có"], ["NV02", "23:00 - 01:00", 2, "Có"], ["NV03", null, null, "Không"]
    ]);
  });

  it("limits empty lists to company readers and managers and enforces explicit lists", () => {
    expect(canOpenReport([], "x", false)).toBe(false);
    expect(canOpenReport([], "x", false, [], true)).toBe(true);
    expect(canOpenReport(["y"], "x", false, [], true)).toBe(false);
    expect(canOpenReport(["@department:d"], "x", false, ["@department:d"])).toBe(true);
    expect(canOpenReport(["a"], "a", false)).toBe(true);
    expect(canOpenReport(["a"], "b", false)).toBe(false);
    expect(canOpenReport(["a"], null, false)).toBe(false);
    expect(canOpenReport(["a"], "b", true)).toBe(true);
  });
});

describe("AT-39 links from report cells", () => {
  it("links scoped late, early and summary rows without exporting navigation IDs", () => {
    const visible = [{ ...people[0], position: { id: "position-a", name: "Sales" } }];
    const days = [day({ lateMinutes: 9, earlyMinutes: 11 }), day({ employeeId: "b", lateMinutes: 1, earlyMinutes: 2 })];
    for (const { rows } of [
      punctualityReport(visible, days, "lateMinutes"),
      punctualityReport(visible, days, "earlyMinutes"),
      summaryReport(visible, days)
    ]) {
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ employeeId: "a", departmentId: sales.id, positionId: "position-a" });
      expect(Object.keys(rows[0].cells).filter(key => key.endsWith("Id"))).toEqual([]);
    }
  });

  it("links a monthly row by employee, department and position IDs outside the Excel cells", () => {
    const employee = { ...people[0], position: { id: "position-a", name: "Sales" } };
    const { rows } = leaveReport([employee], [
      { employeeId: "a", leaveType: "annual", days: [{ date: "2026-12-01", units: 1 }] }
    ], [], "2026-12-01", "2026-12-31");
    expect(rows[0]).toMatchObject({ id: "a:2026-12", employeeId: "a", departmentId: sales.id, positionId: "position-a" });
    expect(Object.keys(rows[0].cells)).toEqual(["code", "fullName", "department", "position", "month", "type:annual"]);
  });

  it("distinguishes identical labels and omits missing departments and aggregate links", () => {
    const employees = [people[0], { ...people[1], department: { ...sales, id: "d-other" } }, { ...people[2], department: null }];
    const rows = workTimeReport(employees, []).rows;
    expect(rows.map(row => [row.employeeId, row.departmentId])).toEqual([["a", sales.id], ["b", "d-other"], ["c", undefined]]);
    expect(departmentHoursReport(employees, []).rows.every(row => !row.departmentId && !row.employeeId)).toBe(true);
  });
});

describe("AT-39 Trial December daily reports", () => {
  it("retains approved hours rounded to zero units in their own month, in scope only", () => {
    const types = [{ code: "UP", name: "Nghỉ không lương" }];
    const result = leaveReport(people, [
      { employeeId: "a", leaveType: "UP", days: [{ date: "2026-12-01", units: 1 }] },
      { employeeId: "b", leaveType: "UP", days: [
        { date: "2026-11-30", units: 1 }, { date: "2026-12-02", units: 0, minutes: 15 },
        { date: "2026-12-03", units: 0, minutes: 20 }
      ] },
      { employeeId: "c", leaveType: "empty", days: [{ date: "2026-12-03", units: 0, minutes: 0 }] },
      { employeeId: "outside", leaveType: "private", days: [{ date: "2026-12-05", units: 0, minutes: 15 }] },
    ], types, "2026-12-01", "2026-12-21");
    expect(result.columns.map(c => c.key)).toEqual(["code", "fullName", "month", "department", "position", "type:UP"]);
    expect(result.rows.map(({ cells }) => [cells.code, cells.month, cells["type:UP"]]))
      .toEqual([["NV01", 12, 1], ["NV02", 12, null]]);
  });

  it("keeps 30p distinct from 1h and totals the same absence reason across requests", () => {
    const date = "2026-12-10";
    const reasons = ["personal", "early", "limited", "outside", "meeting"];
    const result = absenceReport(people, [
      { employeeId: "a", kind: "personal", ranges: [{date, minutes: 60}] },
      { employeeId: "a", kind: "early", ranges: [{date, minutes: 60}] },
      { employeeId: "a", kind: "limited", ranges: [{date, minutes: 30}] },
      { employeeId: "a", kind: "outside", ranges: [{date, minutes: 60}] },
      { employeeId: "b", kind: "limited", ranges: [{date, minutes: 60}] },
      { employeeId: "c", kind: "meeting", ranges: [{date, minutes: 60}] },
      { employeeId: "c", kind: "meeting", ranges: [{date, minutes: 120}] }
    ], reasons.map(key => ({key, label: key})), "2026-12-01", "2026-12-21");
    expect(result.rows.map(row => reasons.map(reason => row.cells["kind:" + reason]))).toEqual([
      ["1h", "1h", "30p", "1h", null], [null, null, "1h", null, null], [null, null, null, null, "3h"]
    ]);
  });
});
