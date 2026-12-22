import { reportOvertimeFormula, reportOvertimeIndex } from "./attendance-report-overtime";
import { overtimeActualReport, overtimeRequestReport, overtimeTotalReport } from "./attendance-reports";

const people = [{ id: "qa", code: "qa", fullName: "QA", department: null, position: null }];
const date = "2026-12-10";
const job = (expression: string, month = "12") => ({
  from: new Date("2026-" + month + "-01"), to: new Date("2026-" + month + "-16"),
  employeeIds: ["qa"], overtimeReportFormula: reportOvertimeFormula([
    { scope: "OVERTIMES", key: "CAL_WORKHOUR", expression },
  ]),
});
const range = { date, fromTime: "18:00", toTime: "23:00", minutes: 300, kind: "weekday", attendanceCloseRequested: false };
const day = { employeeId: "qa", date, shift: null, checkIn: null, checkOut: null, workedMinutes: 480,
  overtimeMinutes: 300, lateMinutes: 0, earlyMinutes: 0, scheduledMinutes: 480 };

describe("AT-39 Trial 586, completed monthly calculations", () => {
  it.each([1, 1.5, 2])("uses factor %s on all three reports without changing raw time", factor => {
    const find = reportOvertimeIndex([job("=WORKHOUR*" + factor)], new Set(["qa"]));
    const requests = [{ employeeId: "qa", compensatory: false, ranges: [{ ...range, convert: find("qa", date) }] }];
    const hours = factor * 5;
    expect(overtimeRequestReport(people, requests, date, date).rows[0].cells).toMatchObject({ hours, yearHours: hours });
    expect(overtimeActualReport(people, requests, new Map(), date, date).rows[0].cells).toMatchObject({ hours, actual: "18:00 - 23:00" });
    expect(overtimeTotalReport(people, [day], requests, "2026-12").rows[0].cells).toMatchObject({ worked: 8 + hours, overtime: hours });
    expect(day.overtimeMinutes).toBe(300);
    expect(requests[0].ranges[0].minutes).toBe(300);
  });
  it("matches Trial 586 DATES lookup, isolates dates and excludes unapproved sources", () => {
    const daily = (key:string, expression:string) => ({ scope:"DATES", key, expression });
    const root = { scope:"OVERTIMES", key:"CAL_WORKHOUR", expression:"=WORKHOUR*SUMIFS(DATES!CAL_MEALDAY,DATES!DATE,DATE)" };
    const make = (expression:string) => reportOvertimeFormula([
      root, daily("CAL_MEALDAY", expression), daily("RATE","=3"), daily("UNUSED","=SALARY"),
    ]);
    const jobs = (formula: string) => reportOvertimeIndex([{ ...job("=WORKHOUR"), overtimeReportFormula:formula }], new Set(["qa"]));
    const formula = make("=RATE");
    expect(formula).not.toContain("SALARY");
    expect(jobs(formula)("qa", date)?.([{start:1080,end:1380}],"weekday",300)).toBe(900);
    const lookup = jobs(make("=IF(DAY(DATE)=10,3,2)"));
    for (const [d,expected] of [["2026-12-10",900],["2026-12-11",600]] as const)
      expect(lookup("qa", d)?.([{start:1080,end:1380}],"weekday",300)).toBe(expected);
    for (const expr of ["=SALARY","=CAL_MEALDAY","=SUM(SHIFTS!WORKHOUR)","=WORKHOUR"])
      expect(make(expr)).toBe("=WORKHOUR");
    expect(reportOvertimeFormula([{...root,expression:"=SUM(DATES!CAL_MEALDAY)"},daily("CAL_MEALDAY","=3")])).toBe("=WORKHOUR");
  });

  it("applies additional Trial 586 criteria only to the current date", () => {
    const evaluate = (source: string) => {
      const snapshot = reportOvertimeFormula([
        { scope:"OVERTIMES", key:"CAL_WORKHOUR", expression:source },
        { scope:"DATES", key:"CAL_MEALDAY", expression:"=3" },
      ]);
      return reportOvertimeIndex([{...job("=WORKHOUR"),overtimeReportFormula:snapshot}], new Set(["qa"]))("qa",date)
        ?.([{start:1080,end:1380}],"weekday",300);
    };
    expect(evaluate('=WORKHOUR*SUMIFS(DATES!CAL_MEALDAY,DATES!DATE,DATE,DATES!CAL_MEALDAY,">0")')).toBe(900);
    expect(evaluate("=WORKHOUR*(1+SUMIFS(DATES!CAL_MEALDAY,DATES!DATE,DATE,DATES!CAL_MEALDAY,4))")).toBe(300);
    expect(evaluate("=WORKHOUR*SUMIFS(DATES!CAL_MEALDAY,DATES!CAL_MEALDAY,4,DATES!DATE,DATE)")).toBe(0);
    expect(evaluate("=WORKHOUR*2*COUNTIFS(DATES!CAL_MEALDAY,3,DATES!DATE,DATE)")).toBe(600);
    expect(evaluate("=WORKHOUR*SUMIFS(DATES!CAL_MEALDAY,DATES!CAL_MEALDAY,3)")).toBeUndefined();
    expect(evaluate("=WORKHOUR*SUMIFS(DATES!CAL_MEALDAY,DATES!DATE,DATE,SHIFTS!WORKHOUR,3)")).toBeUndefined();
  });
  it("resets only the recalculated period and people and ignores protected or dependent expressions", () => {
    const find = reportOvertimeIndex([job("=WORKHOUR"), job("=WORKHOUR*2"), job("=WORKHOUR*2","11")], new Set(["qa"]));
    expect(find("qa", date)).toBeUndefined();
    expect(find("qa", "2026-11-11")).toBeDefined();
    expect(find("other", "2026-11-11")).toBeUndefined();
    expect(find("qa", "2026-11-17")).toBeUndefined();
    for (const expression of ["=SUM(SHIFTS!WORKHOUR)", "=SALARY", "=UNKNOWN", "=1+"]) {
      expect(job(expression).overtimeReportFormula).toBe("=WORKHOUR");
    }
    expect(reportOvertimeFormula([])).toBe("=WORKHOUR");
  });
  it("uses only reachable numeric overtime columns from the completed job, regardless of row order", () => {
    const row = (key:string,expression:string,scope="OVERTIMES") => ({key,expression,scope});
    const root = row("CAL_WORKHOUR","=WORKHOUR*CAL_MEALDAY*1.5");
    const snapshot = reportOvertimeFormula([root,row("CAL_MEALDAY","=1"),row("CAL_MEALDAY","=3","DATES"),row("UNUSED","=SALARY")]);
    expect(snapshot).not.toContain("SALARY");
    const convert = (value:string) => reportOvertimeIndex([{...job("=WORKHOUR"),overtimeReportFormula:value}],
      new Set(["qa"]))("qa",date)?.([{start:1080,end:1380}],"weekday",300);
    expect(convert(snapshot)).toBe(450);
    expect(convert("[bad")).toBe(300);
    for (const expr of ["=CAL_WORKHOUR","=SALARY","=SUM(SHIFTS!WORKHOUR)","=UNKNOWN"]) {
      expect(reportOvertimeFormula([root,row("CAL_MEALDAY",expr)])).toBe("=WORKHOUR");
    }
  });
  it("clips punches and breaks before evaluating separate night rows", () => {
    const convert = reportOvertimeIndex([job("=IF(NIGHT,WORKHOUR*2,WORKHOUR)")], new Set(["qa"]))("qa", date);
    const requests = [{ employeeId: "qa", compensatory: false, ranges: [{ ...range, attendanceCloseRequested: true, convert,
      minutes: 270, workWindows: [{start:1080,end:1200},{start:1230,end:1380}] }] }];
    const punches = new Map([["qa:" + date, { checkIn: 1140, checkOut: 1350 }]]);
    expect(overtimeActualReport(people, requests, punches, date, date).rows[0].cells)
      .toMatchObject({ hours: 3.5, actual: "19:00 - 22:30" });
    expect(overtimeActualReport(people, requests, new Map(), date, date).rows[0].cells.hours).toBeNull();
  });
});

it("AT-39 reconciles the eleven December days with previous months under their own formulas", () => {
  const find = reportOvertimeIndex([job("=WORKHOUR*2", "11"), job("=WORKHOUR*2")], new Set(["qa"]));
  const shifts = (month: string, hours: number[]) => hours.map((duration, index) => {
    const date = "2026-" + month + "-" + String(index + 1).padStart(2, "0");
    return { ...range, date, toTime: (18 + duration) + ":00", minutes: duration * 60, convert: find("qa", date) };
  });
  const tenDays = Array<number>(10).fill(4);
  const requests = [{ employeeId: "qa", compensatory: false, ranges: [
    ...shifts("07", [4]), ...["08", "09", "10", "11"].flatMap(month => shifts(month, tenDays)),
    ...shifts("12", [...tenDays.slice(0, 9), 5, 1]),
  ] }];
  const period = ["2026-12-01", "2026-12-21"] as const;
  const approved = overtimeRequestReport(people, requests, ...period);
  const actual = overtimeActualReport(people, requests, new Map(), ...period);
  const expected = [8, 8, 8, 8, 8, 8, 8, 8, 8, 10, 2];
  expect(approved.rows.map(row => row.cells.hours)).toEqual(expected);
  expect(actual.rows.map(row => row.cells.hours)).toEqual(expected);
  expect(approved.rows.every(row => row.cells.yearHours === 288)).toBe(true);
});

it("AT-39 keeps repeated compensatory ranges and counts each once in the annual total", () => {
  const ranges = [
    { ...range, date: "2026-12-01", fromTime: "03:00", toTime: "04:30", minutes: 90 },
    { ...range, date: "2026-12-02", fromTime: "19:30", toTime: "21:30", minutes: 120 },
  ];
  const requests = [1, 2].map(() => ({ employeeId: "qa", compensatory: true, ranges }));
  const period = ["2026-12-01", "2026-12-21"] as const;
  const approved = overtimeRequestReport(people, requests, ...period);
  const actual = overtimeActualReport(people, requests, new Map(), ...period);
  expect(approved.rows.map(row => row.cells.leaveHours)).toEqual([1.5, 1.5, 2, 2]);
  expect(actual.rows.map(row => row.cells.hours)).toEqual([1.5, 1.5, 2, 2]);
  expect(approved.rows.every(row => row.cells.yearLeaveHours === 7)).toBe(true);
});

it("AT-39 Trial 550 keeps the Jan 1 compensatory window without punches or prior-year hours", () => {
  const jan = "2026-01-01";
  const requests = [{ employeeId: "qa", compensatory: true, ranges: [
    { ...range, date: "2025-12-31", fromTime: "19:00", toTime: "20:00", minutes: 60 },
    { ...range, date: jan, fromTime: "19:00", toTime: "20:30", minutes: 90 },
  ] }];
  const approved = overtimeRequestReport(people, requests, jan, jan);
  const actual = overtimeActualReport(people, requests, new Map(), jan, jan);
  expect(approved.rows).toMatchObject([{ cells: { date: jan, leaveHours: 1.5, yearLeaveHours: 1.5 } }]);
  expect(actual.rows).toMatchObject([{ cells: {
    date: jan, window: "19:00 - 20:30", actual: "19:00 - 20:30", hours: 1.5, status: "Có",
  } }]);
});
