import { dayMap, expandCalendar, partialWindows } from "../../shifts/holiday-calendar";
import type { Holiday } from "@prisma/client";
import { automaticReportUnits } from "../automatic-report-units";
import { Workbook } from "exceljs";
import { calculationWorkbook } from "../calculation-workbook";
import { loadTemplateExtraSources } from "../attendance-template-extra-sources";
import { templateRequestWindows } from "../attendance-template-request-hours";
import { calculateEmployeeDays, outsidePunchMinutes, type CalcPolicy, type CalcShift, type EmployeeDaysInput } from "./employee-days";
import type { Shift } from "@prisma/client";
import { hasTemplateOvertime } from "../attendance-template-overtime-spans";
import { templateSourceDay } from "../attendance-template-sources";
import { clockDetails } from "../attendance-template-detail";
import { compileTemplateFormulas, evaluateTemplateFormulas } from "../attendance-template-formulas";
import type { CalculationTrace } from "../calculation-data";
import { parsePunchTime } from "../attendance.service";

const TZ = "Asia/Ho_Chi_Minh";
// Wall-clock time in Vietnam (UTC+7) as an instant.
const vn = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`);

const policy: CalcPolicy = {
  timezone: TZ,
  workWeekdays: [1, 2, 3, 4, 5],
  defaultShiftId: "hc",
  lateGraceMinutes: 0,
  earlyGraceMinutes: 0,
  lateCountMode: "full",
  missingPunchMode: "pending",
  punchWindowBeforeMinutes: 240,
  punchWindowAfterMinutes: 240,
  roundingMinutes: 0,
  punchPairing: "first_last",
  overnightAttribution: "shift_start",
  workUnitMode: "actual",
  workUnitRoundingHundredths: 1,
  outsideShiftMode: "record",
  holidayPaid: true,
  lateEarlyUnit: "minute",
  overnightSplit: "none",
  continuousShiftMaxDays: 0,
  shiftGapExemptMinutes: 0,
  outsidePunchGaps: false,
  unpaidLeaveCancelsHoliday: false
};

const shift = (id: string, startMinute: number, endMinute: number, extra: Partial<CalcShift> = {}): CalcShift => ({
  id,
  code: id.toUpperCase(),
  type: "fixed",
  startMinute,
  endMinute,
  breakStartMinute: null,
  breakEndMinute: null,
  requiredMinutes: null,
  workUnits: 1,
  lateGraceMinutes: null,
  earlyGraceMinutes: null,
  lateCountMode: null,
  missingPunchMode: null,
  punchWindowBeforeMinutes: null,
  punchWindowAfterMinutes: null,
  autoDetect: false,
  applyDepartmentIds: [],
  applyPositionIds: [],
  ...extra
});

const shifts = new Map([
  ["hc", shift("hc", 8 * 60, 17 * 60, { breakStartMinute: 12 * 60, breakEndMinute: 13 * 60 })],
  ["night", shift("night", 22 * 60, 6 * 60)]
]);

function run(overrides: Partial<EmployeeDaysInput>) {
  return calculateEmployeeDays({
    from: "2026-10-19",
    to: "2026-10-23",
    policy,
    shifts,
    holidays: new Map(),
    assignments: new Map(),
    departmentDefaultShiftId: null,
    employment: { startDate: "2020-01-01", endDate: null },
    punches: [],
    manual: new Map(),
    ...overrides
  });
}

const byDate = (days: ReturnType<typeof run>) => new Map(days.map((day) => [day.workDate, day]));

describe("AT-24 unfinished shifts", () => {
  const date = "2026-10-19";
  const now = +vn(date, "16:59");
  const base = { from: date, to: date, now };
  it("marks no absence before the endpoint, then counts a missed shift", () => {
    for (const time of ["01:15", "08:00", "16:59"]) {
      expect(run({ ...base, now: +vn(date, time) })[0].result).toMatchObject({
        status: "pending", workUnits: 0, workedMinutes: 0, flags: expect.arrayContaining(["shift_pending"])
      });
    }
    expect(run({ ...base, now: +vn(date, "17:00") })[0].result?.status).toBe("absent");
  });
  it("waits until tomorrow for the night shift", () => {
    const data = { ...base, assignments: new Map([[date, "night"]]) };
    expect(run({ ...data, now: +vn("2026-10-20", "05:59") })[0].result?.status).toBe("pending");
    expect(run({ ...data, now: +vn("2026-10-20", "06:00") })[0].result?.status).toBe("absent");
  });
  it("keeps leave, manual status, days off and actual punches", () => {
    expect(run({ ...base, manual: new Map([[date, { status: "absent" }]]) })[0].result?.status).toBe("absent");
    expect(run({ ...base, leave: new Map([[date, { paidUnits: 1, unpaidUnits: 0, windows: [] }]]) })[0].result?.status).toBe("leave");
    expect(run({ ...base, assignments: new Map([[date, null]]) })[0].result?.status).toBe("day_off");
    const punched = { ...base, punches: [vn(date, "08:00")] };
    const open = run(punched)[0].result;
    expect(open).toMatchObject({ checkIn: vn(date, "08:00"), status: "pending" });
    expect(open?.flags).not.toContain("needs_explanation");
    expect(run({ ...punched, now: +vn(date, "17:00") })[0].result?.status).toBe("missing_checkout");
  });
  it("retains the first shift's hours while the second shift is open", () => {
    const data = { ...base, now: +vn(date, "19:00"), planned: new Map([[date,
      { kind: "shifts" as const, shiftIds: ["hc", "night"], title: "QA", planId: "qa", autoAttendance: false }
    ]]) };
    const missed = run(data)[0];
    expect(missed.shiftParts?.map(p => p.status)).toEqual(["absent", "pending"]);
    expect(missed.result?.status).toBe("pending");
    const worked = run({ ...data, punches: [vn(date, "08:00"), vn(date, "17:00")] })[0];
    expect(worked.result).toMatchObject({ status: "on_time", workedMinutes: 480, flags: expect.arrayContaining(["shift_pending"]) });
  });
});

describe("AT-38 Trial sliding clocks",()=>{
  const date="2026-10-19";
  function check(times:string[], config:Partial<CalcShift>, extra:Partial<EmployeeDaysInput>={}) {
    const hc={...shifts.get("hc")!,flexMode:"with_break",flexBeforeMinutes:30,flexAfterMinutes:30,...config};
    return run({from:date,to:date,shifts:new Map([["hc",hc]]),punches:times.map(t=>vn(date,t)),...extra})[0];
  }
  it.each([["08:20","17:20"],["07:50","16:50"]])("moves both endpoints at %s",(start,end)=>{
    const day=check([start,end],{});
    expect(day.result).toMatchObject({workedMinutes:480,lateMinutes:0,earlyMinutes:0,status:"on_time"});
    expect(day.punchCount).toBe(2);
  });
  it("moves the break only in the shift and break mode",()=>{
    const pair=["08:20","12:10"];
    expect(check(pair,{}).result?.workedMinutes).toBe(230);
    expect(check(pair,{flexMode:"shift"}).result?.workedMinutes).toBe(220);
  });
  it("honours the allowed range and waits for the shifted checkout",()=>{
    expect(check(["08:40","17:30"],{}).result?.lateMinutes).toBe(10);
    const cfg={autoCheckoutPositionIds:["p"]};
    const staff={positionId:"p",now:vn(date,"17:19").getTime()};
    expect(check(["08:20"],cfg,staff).result?.flags).not.toContain("auto_checkout");
    expect(check(["08:20"],cfg,{...staff,now:vn(date,"17:20").getTime()}).result?.workedMinutes).toBe(480);
  });
  it("anchors afternoon arrival at the end of the break only with the half-day option",()=>{
    const leave=new Map([[date,{paidUnits:0.5,unpaidUnits:0,windows:[{start:vn(date,"08:00"),end:vn(date,"12:00")}]}]]);
    expect(check(["13:20","17:20"],{flexAfterLeave:true},{leave}).result).toMatchObject({lateMinutes:0,workedMinutes:240});
    expect(check(["13:20","17:20"],{flexAfterLeave:false},{leave}).result?.lateMinutes).toBe(20);
  });
  it("applies automation only to a matching audience and preserves independent assignments",()=>{
    const hc={autoAttendance:true,automationTargets:["@department:QA","@level:executive"]};
    expect(check([],hc,{departmentId:"other"}).result?.workedMinutes).toBe(0);
    expect(check([],hc,{departmentId:"QA"}).result?.workedMinutes).toBe(480);
    expect(check([],hc,{jobLevelId:"executive"}).result?.workedMinutes).toBe(480);
    expect(check([],hc,{departmentId:"other",automaticAttendanceDates:new Set([date])}).result?.workedMinutes).toBe(480);
    const scoped={...hc,autoAttendance:false,autoCheckoutPositionIds:["staff"]};
    expect(check(["08:10"],scoped,{departmentId:"other",positionId:"staff"}).result?.checkOut).toBeNull();
    expect(check(["08:10"],scoped,{departmentId:"QA",positionId:"staff"}).result?.checkOut).toEqual(vn(date,"17:10"));
  });
  it("keeps the overnight shift on its origin date after a sliding start",()=>{
    const night={...shifts.get("night")!,flexMode:"with_break",flexAfterMinutes:30};
    const day=run({from:date,to:date,shifts:new Map([["night",night]]),assignments:new Map([[date,"night"]]),
      punches:[vn(date,"22:15"),vn("2026-10-20","06:15")]})[0];
    expect(day.punchCount).toBe(2);
    expect(day.result).toMatchObject({workedMinutes:480,lateMinutes:0,earlyMinutes:0});
  });
  it("does not generate raw holiday logs",()=>{
    const holidays:EmployeeDaysInput["holidays"]=new Map([[date,{type:"company_off",paid:true}]]);
    for (const state of [false,true]){
      const day=check([],{autoAttendance:true,autoOnHoliday:state},{holidays});
      expect(day.punchCount).toBe(0);
      expect(day.result?.flags.includes("scheduled_auto_attendance")).toBe(state);
    }
  });
});

describe("AT-38 position checkout",()=>{
  const date="2026-10-19", arrival=vn(date,"08:10");
  const calculate=(changes:Partial<EmployeeDaysInput>={})=>run({
    from:date, to:date, positionId:"qa", punches:[arrival], now:vn(date,"17:00").getTime(),
    shifts:new Map([["hc",{...shifts.get("hc")!,autoCheckoutPositionIds:["qa"]}]]), ...changes
  })[0];
  it("supports a level alone, requires every configured scope, and respects an explicit checkout",()=>{
    const target = (positions: string[]=[])=>new Map([["hc",{...shifts.get("hc")!,autoCheckoutPositionIds:positions,autoCheckoutLevelIds:["l2"]}]]);
    expect(calculate({shifts:target(), positionId:null, jobLevelId:"l2"}).result).toMatchObject({workedMinutes:470,lateMinutes:10});
    expect(calculate({shifts:target(["qa"]),jobLevelId:"l2"}).result?.flags).toContain("auto_checkout");
    for(const input of [{shifts:target()}, {shifts:target(["qa"]),jobLevelId:"other"},
      {shifts:target(["other"]),jobLevelId:"l2"}, {shifts:target(),jobLevelId:"l2",punches:[arrival,vn(date,"16:11")],punchDirections:new Map([[+vn(date,"16:11"),"out" as const]])}]) {
      expect(calculate(input).result?.flags).not.toContain("auto_checkout");
    }
  });
  it("keeps real arrival, minutes late and raw count when the shift ends",()=>{
    const d=calculate();
    expect(d.punchCount).toBe(1);
    expect(d.result).toMatchObject({checkIn:arrival, checkOut:vn(date,"17:00"),workedMinutes:470,lateMinutes:10});
    expect(d.result?.flags).toContain("auto_checkout");
    expect(d.result?.flags).not.toContain("scheduled_auto_attendance");
  });
  it("keeps explicit exits, unmatched positions, missing arrivals and unfinished shifts unchanged",()=>{
    const exit = vn(date,"16:42");
    const pair = {punches:[arrival,exit], punchDirections:new Map([[+exit,"out" as const]])};
    for(const overrides of [{positionId:"other"},{positionId:null},{punches:[]},{now:vn(date,"16:59").getTime()},
      {punchDirections:new Map([[arrival.getTime(),"out" as const]])},pair]) {
      expect(calculate(overrides).result?.flags).not.toContain("auto_checkout");
    }
    expect(calculate(pair).result?.checkOut).toEqual(vn(date,"16:42"));
  });
  it("waits for the next morning on an overnight shift",()=>{
    const input={assignments:new Map([[date,"night"]]), shifts:new Map([["night",{...shifts.get("night")!,autoCheckoutPositionIds:["qa"]}]]),punches:[vn(date,"22:00")]};
    expect(calculate({...input,now:vn(date,"23:00").getTime()}).result?.flags).not.toContain("auto_checkout");
    expect(calculate({...input,now:vn("2026-10-20","06:01").getTime()}).result?.checkOut).toEqual(vn("2026-10-20","06:00"));
  });
});

describe("AT-27 per-shift calculation snapshot",()=>{
 it.each(["split","split_full"] as const)("preserves mission credit when %s moves it to a day without a shift",mode=>{
  const days=run({from:"2026-10-23",to:"2026-10-24",policy:{...policy,overnightSplit:mode},assignments:new Map([["2026-10-23","night"],["2026-10-24",null]]),businessTrips:new Map([["2026-10-23",[{start:null,end:null,sourceRequestId:"trip"}]]])});
  expect(days.map(day=>day.result?.workedMinutes)).toEqual([120,360]);
  expect(days.map(day=>day.result?.missionCredits)).toEqual([[expect.objectContaining({requestId:"trip",minutes:120,nightMinutes:120,units:0.25})],[expect.objectContaining({requestId:"trip",minutes:360,nightMinutes:360,units:0.75})]]);
 });
 it("retains actual night minutes and clocks for template formulas without changing the day total",()=>{
  const day=byDate(run({from:"2026-10-19",to:"2026-10-19",assignments:new Map([["2026-10-19","night"]]),punches:[vn("2026-10-19","22:00"),vn("2026-10-20","06:00")]})).get("2026-10-19")!;
  expect(day.result).toMatchObject({workedMinutes:480,nightMinutes:480,workUnits:1});
  expect(day.shiftParts).toEqual([expect.objectContaining({shiftId:"night",workedMinutes:480,nightMinutes:480,checkIn:"2026-10-19T15:00:00.000Z",checkOut:"2026-10-19T23:00:00.000Z",scheduledStart:"2026-10-19T15:00:00.000Z",scheduledEnd:"2026-10-19T23:00:00.000Z"})]);
 });
});

describe("calculateEmployeeDays (AT-11)", () => {
  it("counts a night shift past midnight once, on the day it starts", () => {
    const days = byDate(
      run({
        from: "2026-10-21",
        to: "2026-10-22",
        assignments: new Map([["2026-10-21", "night"], ["2026-10-22", null]]),
        punches: [vn("2026-10-21", "21:58"), vn("2026-10-22", "06:01")]
      })
    );

    const night = days.get("2026-10-21")!.result!;
    expect(night.status).toBe("on_time");
    expect(night.workUnits).toBe(1);
    expect(night.nightMinutes).toBe(480);
    expect(night.checkOut).toEqual(vn("2026-10-22", "06:01"));
    expect(days.get("2026-10-22")!.result!.status).toBe("day_off");
    expect(days.get("2026-10-22")!.punchCount).toBe(0);
  });

  it("splits punches between a night shift and the next morning's shift", () => {
    const days = byDate(
      run({
        from: "2026-10-20",
        to: "2026-10-21",
        assignments: new Map([["2026-10-20", "night"]]),
        punches: [vn("2026-10-20", "22:00"), vn("2026-10-21", "06:00"), vn("2026-10-21", "07:58"), vn("2026-10-21", "17:00")]
      })
    );

    expect(days.get("2026-10-20")!.result!.checkOut).toEqual(vn("2026-10-21", "06:00"));
    const morning = days.get("2026-10-21")!.result!;
    expect(morning.checkIn).toEqual(vn("2026-10-21", "07:58"));
    expect(morning.workUnits).toBe(1);
  });

  it("uses the company default shift on working days and records work on a weekend", () => {
    const days = byDate(
      run({
        from: "2026-10-23",
        to: "2026-10-24",
        punches: [vn("2026-10-23", "08:12"), vn("2026-10-23", "17:00"), vn("2026-10-24", "09:00"), vn("2026-10-24", "11:00")]
      })
    );

    const friday = days.get("2026-10-23")!;
    expect(friday.shiftCode).toBe("HC");
    expect(friday.result!.lateMinutes).toBe(12);
    expect(friday.result!.status).toBe("late");
    const saturday = days.get("2026-10-24")!.result!;
    expect(saturday.status).toBe("day_off");
    expect(saturday.flags).toContain("worked_on_day_off");
    expect(saturday.outsideShiftMinutes).toBe(120);
  });

  it("prefers the department's default shift and a make-up working day", () => {
    const days = byDate(
      run({
        from: "2026-10-24",
        to: "2026-10-24",
        departmentDefaultShiftId: "night",
        holidays: new Map([["2026-10-24", { type: "compensatory_workday" as const, paid: true }]])
      })
    );

    expect(days.get("2026-10-24")!.shiftCode).toBe("NIGHT");
    expect(days.get("2026-10-24")!.result!.status).toBe("absent");
  });

  it("returns no result outside employment and applies HR's adjustment last", () => {
    const days = byDate(
      run({
        from: "2026-10-19",
        to: "2026-10-20",
        employment: { startDate: "2026-10-20", endDate: null },
        manual: new Map([["2026-10-20", { workUnits: 0.5 }]])
      })
    );

    expect(days.get("2026-10-19")!.result).toBeNull();
    const adjusted = days.get("2026-10-20")!.result!;
    expect(adjusted.status).toBe("absent");
    expect(adjusted.workUnits).toBe(0.5);
    expect(adjusted.flags).toContain("adjusted");
  });

  it("treats an archived shift on the schedule as no shift", () => {
    const days = byDate(run({ from: "2026-10-19", to: "2026-10-19", assignments: new Map([["2026-10-19", "gone"]]) }));
    expect(days.get("2026-10-19")!.result!.status).toBe("day_off");
  });
});

describe("parsePunchTime", () => {
  it("reads a time without offset as company wall-clock time", () => {
    expect(parsePunchTime("2026-10-21 08:05:30", TZ)).toEqual(new Date("2026-10-21T01:05:30.000Z"));
    expect(parsePunchTime("2026-10-21T23:59:59.5", TZ)).toEqual(new Date("2026-10-21T16:59:59.500Z"));
  });

  it("keeps an explicit offset", () => {
    expect(parsePunchTime("2026-10-21 08:05:30Z", TZ)).toEqual(new Date("2026-10-21T08:05:30.000Z"));
    expect(parsePunchTime("2026-10-21 08:05:30+0700", TZ)).toEqual(new Date("2026-10-21T01:05:30.000Z"));
  });

  it("rejects impossible dates and other formats", () => {
    expect(parsePunchTime("2026-02-30 08:00:00", TZ)).toBeNull();
    expect(parsePunchTime("2026-10-21 24:00:00", TZ)).toBeNull();
    expect(parsePunchTime("21/10/2026 08:00", TZ)).toBeNull();
  });
});

describe("calculateEmployeeDays with 1Office general settings (AT-28)", () => {
  const at = (date: string, time: string) => new Date(`${date}T${time}+07:00`);

  it("counts lateness by the minute unless seconds are asked for", () => {
    const punches = [at("2026-10-21", "08:00:59"), at("2026-10-21", "16:59:30")];
    const byMinute = byDate(run({ from: "2026-10-21", to: "2026-10-21", punches })).get("2026-10-21")!.result!;
    expect([byMinute.lateMinutes, byMinute.earlyMinutes, byMinute.status]).toEqual([0, 0, "on_time"]);

    const bySecond = byDate(run({ from: "2026-10-21", to: "2026-10-21", punches, policy: { ...policy, lateEarlyUnit: "second" } })).get("2026-10-21")!.result!;
    expect([bySecond.lateMinutes, bySecond.status]).toEqual([1, "late_and_early"]);
  });

  it("shares a night shift's hours with the next day when splitting at midnight", () => {
    const base = { from: "2026-10-21", to: "2026-10-22", assignments: new Map([["2026-10-21", "night"], ["2026-10-22", null]]) };
    // Worked 23:00–06:00: 1 h before midnight, 6 h after.
    const punches = [vn("2026-10-21", "23:00"), vn("2026-10-22", "06:00")];

    const split = byDate(run({ ...base, punches, policy: { ...policy, overnightSplit: "split" } }));
    const first = split.get("2026-10-21")!.result!;
    const second = split.get("2026-10-22")!.result!;
    expect([first.workedMinutes, second.workedMinutes]).toEqual([60, 360]);
    expect(first.workUnits + second.workUnits).toBeCloseTo(0.88, 2);
    expect(first.lateMinutes).toBe(60);
    expect(first.flags).toContain("split_to_next");
    expect(second.flags).toContain("split_from_previous");
    expect(second.status).toBe("day_off");

    // By the shift's own hours: 2 h of 8 before midnight, whatever was worked.
    const full = byDate(run({ ...base, punches, policy: { ...policy, overnightSplit: "split_full" } }));
    expect([full.get("2026-10-21")!.result!.workedMinutes, full.get("2026-10-22")!.result!.workedMinutes]).toEqual([105, 315]);

    // Off: everything stays on the shift's day.
    const off = byDate(run({ ...base, punches }));
    expect([off.get("2026-10-21")!.result!.workedMinutes, off.get("2026-10-22")!.result!.workedMinutes]).toEqual([420, 0]);
  });

  it("counts a run of shift days in full with a check-in on the first and a check-out on the last", () => {
    // Mon in 08:00, Tue nothing, Wed out 17:00.
    const punches = [vn("2026-10-19", "08:00"), vn("2026-10-21", "17:00")];
    const joined = byDate(run({ from: "2026-10-19", to: "2026-10-21", punches, policy: { ...policy, continuousShiftMaxDays: 3 } }));
    for (const date of ["2026-10-19", "2026-10-20", "2026-10-21"]) {
      const day = joined.get(date)!.result!;
      expect([date, day.status, day.workUnits]).toEqual([date, "on_time", 1]);
      expect(day.flags).toContain("continuous_shift");
    }

    // Longer than allowed: left as forgotten punches.
    const tooLong = byDate(run({ from: "2026-10-19", to: "2026-10-21", punches, policy: { ...policy, continuousShiftMaxDays: 2 } }));
    expect(["2026-10-19", "2026-10-20", "2026-10-21"].map((date) => tooLong.get(date)!.result!.status)).toEqual(["missing_checkout", "absent", "missing_checkin"]);

    // A day HR changed by hand breaks the run.
    const manual = new Map([["2026-10-20", { workUnits: 0.5 }]]);
    const broken = byDate(run({ from: "2026-10-19", to: "2026-10-21", punches, manual, policy: { ...policy, continuousShiftMaxDays: 3 } }));
    expect(broken.get("2026-10-19")!.result!.status).toBe("missing_checkout");
  });

  it("sees a run that starts before the requested range", () => {
    const punches = [vn("2026-10-19", "08:00"), vn("2026-10-20", "17:00")];
    const days = byDate(run({ from: "2026-10-20", to: "2026-10-20", punches, policy: { ...policy, continuousShiftMaxDays: 2 } }));
    expect(days.size).toBe(1);
    expect(days.get("2026-10-20")!.result!.status).toBe("on_time");
  });
});

describe("calculateEmployeeDays detecting shifts from punches (AT-29)", () => {
  // Two shop shifts the punches may pick on days without an assignment.
  const detected = new Map([
    ...shifts,
    ["morning", shift("morning", 6 * 60, 14 * 60, { autoDetect: true, applyDepartmentIds: ["shop"] })],
    ["evening", shift("evening", 14 * 60, 22 * 60, { autoDetect: true, applyDepartmentIds: ["shop"] })]
  ]);
  const shop = { shifts: detected, departmentId: "shop", positionId: null };

  it("AT-38 requires a matching job title in addition to the department", () => {
    const choices = new Map(detected);
    choices.set("evening", { ...choices.get("evening")!, applyJobTitleIds: ["manager"] });
    const result = (jobTitleId: string | null) => byDate(run({ ...shop, shifts: choices, jobTitleId,
      from: "2026-10-21", to: "2026-10-21", punches: [vn("2026-10-21", "13:55"), vn("2026-10-21", "22:02")] })).get("2026-10-21")!;
    expect(result("manager").shiftCode).toBe("EVENING");
    expect(result("other").shiftCode).not.toBe("EVENING");
    expect(result(null).shiftCode).not.toBe("EVENING");
  });

  it("takes the shift whose hours fit the punches, instead of the default", () => {
    const days = byDate(run({ ...shop, from: "2026-10-21", to: "2026-10-22", punches: [vn("2026-10-21", "13:55"), vn("2026-10-21", "22:02"), vn("2026-10-22", "05:58"), vn("2026-10-22", "14:01")] }));
    const evening = days.get("2026-10-21")!;
    expect([evening.shiftCode, evening.result!.status, evening.result!.workUnits]).toEqual(["EVENING", "on_time", 1]);
    expect(evening.result!.flags).toContain("auto_shift");
    expect(days.get("2026-10-22")!.shiftCode).toBe("MORNING");
  });

  it("keeps the default when it fits best, and detects on a free day too", () => {
    const days = byDate(run({ ...shop, from: "2026-10-23", to: "2026-10-24", punches: [vn("2026-10-23", "07:58"), vn("2026-10-23", "17:02"), vn("2026-10-24", "06:00"), vn("2026-10-24", "14:00")] }));
    expect(days.get("2026-10-23")!.shiftCode).toBe("HC");
    expect(days.get("2026-10-23")!.result!.flags).not.toContain("auto_shift");
    // Saturday has no default shift: the punches make it a morning shift instead of work on a day off.
    expect([days.get("2026-10-24")!.shiftCode, days.get("2026-10-24")!.result!.status]).toEqual(["MORNING", "on_time"]);
  });

  it("leaves assigned days, holidays, days without punches and other departments alone", () => {
    const punches = [vn("2026-10-21", "14:00"), vn("2026-10-21", "22:00")];
    const assigned = byDate(run({ ...shop, from: "2026-10-21", to: "2026-10-21", punches, assignments: new Map([["2026-10-21", "hc"]]) }));
    expect(assigned.get("2026-10-21")!.shiftCode).toBe("HC");

    const holiday = byDate(run({ ...shop, from: "2026-10-21", to: "2026-10-21", punches, holidays: new Map([["2026-10-21", { type: "holiday", paid: true }]]) }));
    // Worked on a holiday: counted on the scheduled shift as before, never a detected one.
    expect(holiday.get("2026-10-21")!.shiftCode).toBe("HC");
    expect(holiday.get("2026-10-21")!.result!.flags).toEqual(expect.arrayContaining(["worked_on_holiday"]));
    expect(holiday.get("2026-10-21")!.result!.flags).not.toContain("auto_shift");

    const empty = byDate(run({ ...shop, from: "2026-10-21", to: "2026-10-21" }));
    expect([empty.get("2026-10-21")!.shiftCode, empty.get("2026-10-21")!.result!.status]).toEqual(["HC", "absent"]);

    const office = byDate(run({ ...shop, departmentId: "office", from: "2026-10-21", to: "2026-10-21", punches }));
    expect(office.get("2026-10-21")!.shiftCode).toBe("HC");
  });
});

// Phase 3b task 9: an approved explanation (LV-20) counts as the missing punch of its work date.
describe("calculateEmployeeDays with approved explanations", () => {
  it("fills a forgotten check-out", () => {
    const days = run({ punches: [vn("2026-10-21", "08:00")], explanations: new Map([["2026-10-21", [vn("2026-10-21", "17:00")]]]) });
    expect(days.find((day) => day.workDate === "2026-10-21")!.result).toMatchObject({ status: "on_time", workUnits: 1, flags: ["explained"] });
  });

  it("gives a night shift's explained check-out to the shift's date, not the calendar date", () => {
    const days = run({
      assignments: new Map([["2026-10-21", "night"]]),
      punches: [vn("2026-10-21", "22:00")],
      explanations: new Map([["2026-10-21", [vn("2026-10-22", "06:00")]]])
    });
    expect(days.find((day) => day.workDate === "2026-10-21")!.result).toMatchObject({ status: "on_time", workedMinutes: 480 });
    // The 06:00 check-out is not also taken by the next day's office shift.
    expect(days.find((day) => day.workDate === "2026-10-22")).toMatchObject({ punchCount: 0, result: { status: "absent" } });
  });

  it("passes approved time out and overtime through to the day", () => {
    const days = run({
      punches: [vn("2026-10-21", "08:00"), vn("2026-10-21", "17:00")],
      absences: new Map([["2026-10-21", [{ start: vn("2026-10-21", "14:00"), end: vn("2026-10-21", "16:00"), counted: false }]]]),
      overtime: new Map([["2026-10-21", 120]])
    });
    expect(days.find((day) => day.workDate === "2026-10-21")!.result).toMatchObject({ workedMinutes: 360, overtimeMinutes: 120 });
  });
});

// Phase 3b task 12 (LV-22): an approved business trip counts as worked.
describe("calculateEmployeeDays with business trips", () => {
  it.each([{punches:[]},{punches:[vn("2026-10-21","08:00")]}])("requires a complete punch pair instead of granting a trip automatically: %j", ({punches})=>{
    const day=run({from:"2026-10-21",to:"2026-10-21",punches,businessTrips:new Map([["2026-10-21",[{start:null,end:null,requiresPunches:true}]]])})[0];
    expect(day.result).toMatchObject({workedMinutes:0,workUnits:0});
    expect(day.result?.flags).toContain("business_trip");
    expect(day.result?.flags).toContain("absence_requires_punches");
  });
  it("uses actual lateness and worked time when the trip requires punches",()=>{
    const day=run({from:"2026-10-21",to:"2026-10-21",punches:[vn("2026-10-21","08:30"),vn("2026-10-21","17:00")],businessTrips:new Map([["2026-10-21",[{start:null,end:null,requiresPunches:true}]]])})[0];
    expect(day.result).toMatchObject({workedMinutes:450,lateMinutes:30,status:"late"});
  });
  it("does not use scheduled automatic attendance to bypass a punch-required trip",()=>{
    const day=run({from:"2026-10-21",to:"2026-10-21",planned:new Map([["2026-10-21",{kind:"shifts",shiftIds:["hc"],autoAttendance:true,title:"QA",planId:"p"}]]),businessTrips:new Map([["2026-10-21",[{start:null,end:null,requiresPunches:true}]]])})[0];
    expect(day.result).toMatchObject({workedMinutes:0,workUnits:0});
    expect(day.result?.flags).not.toContain("scheduled_auto_attendance");
  });
  it("keeps company absence from lending time when its reason requires punches",()=>{
    const absence={start:vn("2026-10-21","08:00"),end:vn("2026-10-21","17:00"),counted:true,requiresPunches:true};
    const missing=run({from:"2026-10-21",to:"2026-10-21",absences:new Map([["2026-10-21",[absence]]])})[0];
    expect(missing.result).toMatchObject({workedMinutes:0,workUnits:0});
    const present=run({from:"2026-10-21",to:"2026-10-21",punches:[vn("2026-10-21","08:30"),vn("2026-10-21","17:00")],absences:new Map([["2026-10-21",[absence]]])})[0];
    expect(present.result).toMatchObject({workedMinutes:450,lateMinutes:30});
  });
  it("counts a whole trip day as a full day worked without punches", () => {
    const days = run({ businessTrips: new Map([["2026-10-21", [{ start: null, end: null }]]]) });
    expect(days.find((day) => day.workDate === "2026-10-21")!.result).toMatchObject({ status: "on_time", workUnits: 1, workedMinutes: 480, checkIn: null, flags: ["absence", "business_trip"] });
  });

  it("adds the afternoon away to a morning worked", () => {
    const days = run({ punches: [vn("2026-10-21", "08:00"), vn("2026-10-21", "12:00")], businessTrips: new Map([["2026-10-21", [{ start: vn("2026-10-21", "13:00"), end: null }]]]) });
    expect(days.find((day) => day.workDate === "2026-10-21")!.result).toMatchObject({ status: "on_time", workUnits: 1, earlyMinutes: 0 });
  });

  it("ignores a trip on a day without a shift", () => {
    const days = run({ from: "2026-10-24", to: "2026-10-24", businessTrips: new Map([["2026-10-24", [{ start: null, end: null }]]]) });
    expect(days[0].result).toMatchObject({ status: "day_off", workUnits: 0 });
  });
});

describe("AT-31 multiple assigned shifts and mobile attendance", () => {
  const day = "2026-10-19";
  const morning=shift("morning",480,720,{workUnits:0.5}); const afternoon=shift("afternoon",780,1020,{workUnits:0.5});
  const planned = { shiftIds:["morning","afternoon"],kind:"shifts" as const,title:"QA",planId:"plan",autoAttendance:false };
  const multiple = (overrides: Partial<EmployeeDaysInput> = {}) => run({from:day,to:day,shifts:new Map([[morning.id,morning],[afternoon.id,afternoon]]),planned:new Map([[day,planned]]),...overrides})[0];
  it("counts the two shifts separately without counting the gap",()=>{
    const result=multiple({punches:[vn(day,"08:00"),vn(day,"12:00"),vn(day,"13:00"),vn(day,"17:00") ]});
    expect(result.shiftCode).toBe("MORNING + AFTERNOON");expect(result.result).toMatchObject({workedMinutes:480,workUnits:1,lateMinutes:0,earlyMinutes:0,status:"on_time"});expect(result.punchCount).toBe(4);
  });
  it("preserves a missing punch in the second shift",()=>{const result=multiple({punches:[vn(day,"08:00"),vn(day,"12:00"),vn(day,"13:00")]});expect(result.result?.status).toBe("missing_checkout");expect(result.result?.workUnits).toBe(0.5);});
  it("lets a shared boundary serve as checkout and checkin without double-counting minutes",()=>{const second=shift("afternoon",720,960,{workUnits:0.5});const result=multiple({shifts:new Map([[morning.id,morning],[second.id,second]]),punches:[vn(day,"08:00"),vn(day,"12:00"),vn(day,"16:00")]});expect(result.result).toMatchObject({workedMinutes:480,workUnits:1,status:"on_time"});expect(result.punchCount).toBe(3);});
  it("grants automatic attendance after shift end without inventing raw logs",()=>{const result=multiple({now:vn(day,"18:00").getTime(),planned:new Map([[day,{...planned,autoAttendance:true}]])});expect(result.result).toMatchObject({workedMinutes:480,workUnits:1,status:"on_time"});expect(result.result?.flags).toContain("scheduled_auto_attendance");});
  it("does not grant future hours before the shift ends",()=>{const result=multiple({now:vn(day,"07:00").getTime(),planned:new Map([[day,{...planned,autoAttendance:true}]])});expect(result.result?.workUnits).toBe(0);expect(result.result?.flags).not.toContain("scheduled_auto_attendance");});
  it("applies an HR unit override once for the whole day",()=>{const result=multiple({planned:new Map([[day,{...planned,autoAttendance:true}]]),manual:new Map([[day,{workUnits:0.75}]])});expect(result.result?.workUnits).toBe(0.75);});
});

describe("Khoảng thời gian rỗi được phép miễn chốt (AT-45)", () => {
  const day = "2026-10-19";
  const morning=shift("morning",480,720,{workUnits:0.5}); const afternoon=shift("afternoon",730,1020,{workUnits:0.5});
  const planned = { shiftIds:["morning","afternoon"],kind:"shifts" as const,title:"QA",planId:"plan",autoAttendance:false };
  const twoShifts = (gap: number) => run({from:day,to:day,shifts:new Map([[morning.id,morning],[afternoon.id,afternoon]]),planned:new Map([[day,planned]]),punches:[vn(day,"08:00"),vn(day,"17:00")],policy:{...policy,shiftGapExemptMinutes:gap}})[0];
  it("counts two shifts 10 minutes apart as continuous work within a 15-minute allowance", () => {
    const result = twoShifts(15);
    expect(result.result).toMatchObject({ workUnits: 1, status: "on_time", flags: expect.arrayContaining(["shift_gap_joined"]) });
  });
  it("still needs the middle punches when the gap is larger than the allowance or the setting is off", () => {
    expect(twoShifts(5).result?.status).not.toBe("on_time");
    expect(twoShifts(0).result?.status).not.toBe("on_time");
  });
});

describe("Tính thời gian ra ngoài trong ca theo chốt vào/ra (AT-51)", () => {
  const day = "2026-10-19";
  const punch = (time: string) => vn(day, time);
  const labels = (entries: Array<[string, "in" | "out"]>) => new Map(entries.map(([time, direction]) => [punch(time).getTime(), direction] as const));
  const punches = ["08:00", "10:00", "10:30", "14:00", "15:00", "15:20", "17:00"].map(punch);
  const directions = labels([["08:00", "in"], ["10:00", "out"], ["10:30", "in"], ["14:00", "out"], ["15:20", "in"], ["17:00", "out"]]);
  const outside = (on: boolean) => run({ from: day, to: day, punches, punchDirections: directions, policy: { ...policy, outsidePunchGaps: on } })[0].shiftParts?.[0]?.outsideMinutes;

  it("adds each Ra → next Vào gap inside the shift and skips unlabelled punches", () => {
    // 10:00→10:30 and 14:00→15:20 (15:00 has no label); the last Ra has no Vào after it.
    expect(outside(true)).toBe(110);
  });
  it("is 0 when the setting is off", () => {
    expect(outside(false)).toBe(0);
  });
  it("ignores a Vào without an Ra before it and gaps outside the shift", () => {
    const shiftWindow = { start: punch("08:00").getTime(), end: punch("17:00").getTime() };
    expect(outsidePunchMinutes([punch("07:00"), punch("09:00")], labels([["07:00", "out"], ["09:00", "in"]]), shiftWindow)).toBe(0);
    expect(outsidePunchMinutes([punch("09:00"), punch("09:30")], labels([["09:00", "in"], ["09:30", "in"]]), shiftWindow)).toBe(0);
    expect(outsidePunchMinutes([punch("09:00"), punch("09:30")], undefined, shiftWindow)).toBe(0);
  });
});

describe("independent employee automatic attendance (AT-38)", () => {
  it("grants scheduled hours after shift end without raw logs, only inside effective range", () => {
    const days = byDate(run({ automaticAttendanceDates: new Set(["2026-10-20"]), now: vn("2026-10-21","18:00").getTime() }));
    expect(days.get("2026-10-20")?.result).toMatchObject({workedMinutes:480,workUnits:1,status:"on_time",flags:expect.arrayContaining(["scheduled_auto_attendance"])});
    expect(days.get("2026-10-20")?.punchCount).toBe(0);
    expect(days.get("2026-10-19")?.result?.workUnits).toBe(0);
  });
  it("does not grant work before shift end, on holiday or assigned rest", () => {
    const dates = new Set(["2026-10-19","2026-10-20","2026-10-21"]);
    const days = byDate(run({ automaticAttendanceDates: dates, now: vn("2026-10-21","12:00").getTime(), holidays: new Map([["2026-10-19",{type:"holiday",paid:true}]]), assignments:new Map([["2026-10-20",null]]) }));
    expect(days.get("2026-10-19")?.result?.flags).not.toContain("scheduled_auto_attendance");
    expect(days.get("2026-10-20")?.result?.workUnits).toBe(0);
    expect(days.get("2026-10-21")?.result?.workUnits).toBe(0);
  });
});

describe("automatic attendance configured directly on shift",()=>{
  it("uses the shift rule only after shift end, without creating punches",()=>{
    const configured=new Map(shifts);
    configured.set("hc",{...shifts.get("hc")!,autoAttendance:true});
    const days=byDate(run({shifts:configured,now:vn("2026-10-22","12:00").getTime()}));
    expect(days.get("2026-10-21")).toMatchObject({punchCount:0,result:{workUnits:1,workedMinutes:480}});
    expect(days.get("2026-10-22")?.result?.flags).not.toContain("scheduled_auto_attendance");
    expect(days.get("2026-10-22")?.result?.workUnits).toBe(0);
  });
});

// AT-56: "Đơn xin nghỉ Không lương vào ngày lễ thì sẽ không ghi nhận công lễ".
describe("calculateEmployeeDays with unpaid leave on a holiday (AT-56)", () => {
  const holidays = new Map([["2026-10-21", { type: "holiday" as const, paid: true }]]);
  const unpaid = (units: number) => new Map([["2026-10-21", { paidUnits: 0, unpaidUnits: units, windows: [] }]]);
  const day = (days: ReturnType<typeof run>) => days.find((item) => item.workDate === "2026-10-21")!.result!;
  it("keeps the holiday credit when off", () => {
    expect(day(run({ holidays, leave: unpaid(1) }))).toMatchObject({ status: "holiday", paidLeaveUnits: 1, workUnits: 0 });
  });
  it("counts the day by the unpaid leave when it covers the whole shift", () => {
    const result = day(run({ policy: { ...policy, unpaidLeaveCancelsHoliday: true }, holidays, leave: unpaid(1) }));
    expect(result).toMatchObject({ status: "leave", paidLeaveUnits: 0, workUnits: 0 });
    expect(result.flags).toContain("holiday_unpaid_leave");
  });
  it("keeps the holiday for part of the shift or paid leave", () => {
    const on = { ...policy, unpaidLeaveCancelsHoliday: true };
    expect(day(run({ policy: on, holidays, leave: unpaid(0.5) }))).toMatchObject({ status: "holiday", paidLeaveUnits: 1 });
    const paid = new Map([["2026-10-21", { paidUnits: 1, unpaidUnits: 0, windows: [] }]]);
    expect(day(run({ policy: on, holidays, leave: paid }))).toMatchObject({ status: "holiday" });
  });
});

describe("calculateEmployeeDays — fixed overtime windows (AT-30)", () => {
  const withOvertime = (overtimeOnShiftDate: boolean) => new Map([
    ...shifts,
    ["ot", shift("ot", 8 * 60, 17 * 60, { overtimeSegments: [{ startMinute: 22 * 60, endMinute: 2 * 60, nextDay: false, mode: "work", workUnits: null }], overtimeOnShiftDate })]
  ]);
  const punches = [vn("2026-10-21", "08:00"), vn("2026-10-22", "01:30")];

  it("collects punches up to the end of the window and moves the minutes past midnight to the next date", () => {
    const days = byDate(run({ shifts: withOvertime(false), assignments: new Map([["2026-10-21", "ot"]]), punches }));
    expect(days.get("2026-10-21")!.result).toMatchObject({ workedMinutes: 540, overtimeMinutes: 120 });
    expect(days.get("2026-10-22")!.result).toMatchObject({ overtimeMinutes: 90 });
    expect(days.get("2026-10-21")!.result!.carryOvertimeMinutes).toBeUndefined();
  });

  it("keeps them on the shift's date when Tính giờ ca làm thêm theo ngày của ca chính is ticked", () => {
    const days = byDate(run({ shifts: withOvertime(true), assignments: new Map([["2026-10-21", "ot"]]), punches }));
    expect(days.get("2026-10-21")!.result).toMatchObject({ overtimeMinutes: 210 });
    expect(days.get("2026-10-22")!.result).toMatchObject({ overtimeMinutes: 0 });
  });
});

describe("AT-38 Trial 553, employee schedule and approved absences", () => {
  const date = "2026-12-10";
  const interval = (start: string, end: string, counted: boolean, requiresPunches: boolean) => ({
    start: vn(date, start), end: vn(date, end), counted, requiresPunches
  });
  const fixture = {
    from: date, to: date, now: vn(date, "17:01").getTime(),
    absences: new Map([[date, [
      interval("09:00", "10:00", false, false), interval("10:00", "11:00", true, true),
      interval("11:00", "11:30", false, true), interval("14:00", "15:00", false, true)
    ]]])
  };
  const automaticAttendanceDates = new Set([date]);
  it("AT-38 Trial 553 separates the physical pair from the unpaid absence duration", () => {
    const punches = [vn(date, "08:09"), vn(date, "16:49")];
    const day = run({ ...fixture, punches })[0];
    expect(day.result).toMatchObject({ workedMinutes: 250, lateMinutes: 9, earlyMinutes: 11 });
    expect(day.shiftParts?.[0].unpaidAbsenceMinutes).toBe(150);
    const windows = fixture.absences.get(date)!;
    expect(windows[1].counted).toBe(true);
    const distinct = [windows[0], windows[1], windows[3]];
    const separate = run({ ...fixture, punches, absences: new Map([[date, distinct]]) })[0];
    expect(separate.result?.workedMinutes).toBe(340);
  });
  it("AT-38 Trial 585 counts two consecutive automatic shifts once each without physical punches", () => {
    const morning = shift("first", 420, 720);
    const afternoon = shift("second", 720, 1020);
    const plan = { shiftIds: [morning.id, afternoon.id], kind: "shifts" as const, title: "QA", planId: "1093", autoAttendance: false };
    const day = run({ from: date, to: date, now: vn(date,"18:00").getTime(), automaticAttendanceDates,
      planned: new Map([[date, plan]]), shifts: new Map([[morning.id, morning], [afternoon.id, afternoon]]) })[0];
    expect(day.punchCount).toBe(0);
    expect(day.result).toMatchObject({ workedMinutes: 600, workUnits: 2, checkIn: vn(date,"07:00"), checkOut: vn(date,"17:00") });
  });
  it("uses the scheduled endpoints, deducts 150 unpaid minutes and preserves the zero physical punch count", () => {
    const day = run({ ...fixture, automaticAttendanceDates })[0];
    expect(day.punchCount).toBe(0);
    expect(day.result).toMatchObject({ workedMinutes: 330, checkIn: vn(date, "08:00"), checkOut: vn(date, "17:00"),
      flags: expect.arrayContaining(["scheduled_auto_attendance"]) });
    expect(day.result!.workedMinutes / 480).toBe(0.6875);
  });
  it("does not award a missing check-in without an effective rule, before shift end, on rest, or for a punch-required mission", () => {
    for (const variant of [
      {}, { automaticAttendanceDates: new Set(["2026-12-11"]) },
      { automaticAttendanceDates, now: vn(date, "16:59").getTime() },
      { automaticAttendanceDates, assignments: new Map([[date, null]]) },
      { automaticAttendanceDates, businessTrips: new Map([[date, [{ start: null, end: null, requiresPunches: true }]]]) }
    ]) {
      const day = run({ ...fixture, ...variant })[0];
      expect(day.result?.workedMinutes).toBe(0);
      expect(day.result?.flags).not.toContain("scheduled_auto_attendance");
    }
  });
});

describe("AT-38 position checkout in a split workday", () => {
  const date = "2026-12-10";
  const plan = { shiftIds: ["am", "pm"], title: "QA", planId: "qa", kind: "shifts" as const, autoAttendance: false };
  const input: Partial<EmployeeDaysInput> = {
    from: date, to: date, now: +vn(date, "18:00"), positionId: "qa",
    planned: new Map([[date, plan]]),
    shifts: new Map([
      ["am", shift("am", 480, 720, { workUnits: 0.5, autoCheckoutPositionIds: ["qa"] })],
      ["pm", shift("pm", 780, 1020, { workUnits: 0.5, autoCheckoutPositionIds: ["qa"] })],
    ]),
  };

  it("fills just the missing checkout and keeps the other shift's real early exit", () => {
    const punches = [vn(date, "08:10"), vn(date, "13:00"), vn(date, "16:40")];
    const day = run({ ...input, punches, punchDirections: new Map([[+punches[2], "out"]]) })[0];
    expect(day.punchCount).toBe(3);
    expect(day.result).toMatchObject({ workedMinutes: 450, lateMinutes: 10, earlyMinutes: 20, checkOut: punches[2] });
    expect(day.result?.flags).toContain("auto_checkout");
    expect(run({ ...input, punches, positionId: "other" })[0].result?.flags).not.toContain("auto_checkout");
  });

  it("keeps an approved morning checkout separate from a position checkout in the afternoon", () => {
    const day = run({ ...input, punches: [vn(date, "08:10"), vn(date, "13:00")],
      explanations: new Map([[date, [vn(date, "11:40")]]]) })[0];
    expect(day.punchCount).toBe(3);
    expect(day.result?.workedMinutes).toBe(450);
    expect(day.result?.checkOut).toEqual(vn(date, "17:00"));
    expect(day.result?.flags).toContain("auto_checkout");
  });

  it("does not create a second arrival from a checkout at the boundary", () => {
    const noon = vn(date, "12:00");
    const day = run({ ...input, shifts: new Map([
      ["am", shift("am", 480, 720, {workUnits: 0.5})],
      ["pm", shift("pm", 720, 1020, {workUnits: 0.5, autoCheckoutPositionIds: ["qa"]})]
    ]), punches: [vn(date, "08:00"), noon], punchDirections: new Map([[+noon, "out"]]) })[0];
    expect(day.result?.workedMinutes).toBe(240);
    expect(day.result?.flags).not.toContain("auto_checkout");
    expect(day.punchCount).toBe(2);
  });
});

describe("AT-38 / AT-22 / AT-28 Trial attendance boundaries", () => {
  const date = "2026-10-21";
  const clock = (time: string) => vn(date, time);
  const once = (settings: Partial<CalcShift>, extra: Partial<EmployeeDaysInput> = {}) =>
    run({from: date, to: date, shifts: new Map([["hc", {...shifts.get("hc")!, ...settings}]]), ...extra})[0];
  const requests = (...times: string[][]) => {
    const windows = times.map(([start, end]) => ({start: clock(start), end: clock(end)}));
    return {
      overtimeWindows: new Map([[date, windows]]),
      overtime: new Map([[date, windows.reduce((n, w) => n + (+w.end - +w.start) / 60000, 0)]])
    };
  };

  it.each([true, false])("supplies only scheduled parts on automatic days, required mid punches=%s", required => {
    const settings = {midShiftPunchRequired: required, midShiftOvertimeMode: "auto", autoCheckoutPositionIds: ["qa"]};
    const day = once(settings, {automaticAttendanceDates: new Set([date]), positionId: "qa", now: +clock("18:00")});
    expect(day.punchCount).toBe(0);
    expect(day.result).toMatchObject({status: "on_time", workUnits: 1, workedMinutes: 480, overtimeMinutes: 0});
    expect(day.shiftParts?.[0].flags).toContain("scheduled_auto_attendance");
    expect(day.result?.flags).not.toContain("auto_checkout");
    expect(once(settings, {now: +clock("18:00")}).result?.status).toBe("absent");
    expect(once({...settings, autoAttendance: true}, {now: +clock("11:00")}).result?.workUnits).toBe(0);
  });

  it("preserves real auto-mode break overtime only with real evidence", () => {
    const day = once({autoAttendance:true,midShiftOvertimeMode:"auto"}, {punches:[clock("08:00"),clock("17:00")]});
    expect(day.result).toMatchObject({workedMinutes:480, overtimeMinutes:60});
  });

  it("excludes the fixed main shift and a rejected lunch from an OT request, keeping disjoint minutes", () => {
    const day = once({midShiftOvertimeMode:"reject"}, {...requests(["07:30","17:30"],["17:15","18:00"]), punches:[clock("08:00"), clock("18:00")]});
    expect(day.result).toMatchObject({workedMinutes:480, overtimeMinutes:90, overtimeByKind:{normalDay:90}});
    expect(day.result?.overtimeSpans).toHaveLength(2);
    const covered = once({},requests(["09:00","16:30"]));
    expect(covered.result?.overtimeMinutes).toBe(0);
    expect(covered.result?.flags).not.toContain("overtime");
  });

  it("honors requested lunch, counts an automatically credited break once, and preserves an HR override", () => {
    const data = {...requests(["11:45","12:30"]), punches:[clock("08:00"),clock("17:00")]};
    expect(once({midShiftOvertimeMode:"request"},data).result).toMatchObject({overtimeMinutes:30,breakWorkedMinutes:30});
    expect(once({midShiftOvertimeMode:"auto"},data).result?.overtimeMinutes).toBe(60);
    expect(once({}, {...data, manual:new Map([[date,{overtimeMinutes:15}]])}).result?.overtimeMinutes).toBe(15);
  });

  it("uses all shifts on the roster and leaves the real inter-shift gap available", () => {
    const day = once({}, {...requests(["11:00","14:00"]),
      shifts:new Map([["a",shift("a",480,720)],["b",shift("b",780,1020)]]),
      planned:new Map([[date,{kind:"shifts",shiftIds:["a","b"],autoAttendance:false,planId:"p",title:"Test"}]])});
    expect(day.result?.overtimeMinutes).toBe(60);
    expect(day.result?.overtimeSpans).toEqual([{start:clock("12:00").toISOString(),end:clock("13:00").toISOString()}]);
  });

  it("retains a 21-second paid request after clipping the main shift, unless HR cleared it", () => {
    const end = new Date(+clock("17:00") + 21000);
    const input = {
      punches: [clock("08:00"), end],
      overtimeWindows: new Map([[date, [{ start: clock("16:00"), end }]]]),
      overtime: new Map([[date, 60]])
    };
    const day = once({}, input);
    expect(day.result?.overtimeMinutes).toBe(0);
    const policySnapshot = { overtimeSpans: day.result!.overtimeSpans, shiftParts: day.shiftParts };
    const raw = { ...day.result!, policySnapshot };
    expect(hasTemplateOvertime(raw)).toBe(true);
    const source = templateSourceDay(raw, date, new Map([["hc", shifts.get("hc") as unknown as Shift]]), [], {}, TZ);
    expect(source.overtimeParts).toHaveLength(1);
    expect(source.overtimeParts[0]).toMatchObject({ START: "17:00:00", END: "17:00:21", WORKMINUTE: 0, NIGHT: 0 });
    const formulas = compileTemplateFormulas([{
      scope: "OVERTIMES", key: "CAL_WORKDAY", label: "OT", kind: "formula",
      expression: "ROUND(WORKHOUR,2)/8", result: "number", personal: true, company: true, description: ""
    }]);
    const result = evaluateTemplateFormulas(formulas, [{ date, source }], [date]);
    expect(result.issues).toEqual([]);
    expect(result.days[0].columns?.["OVERTIMES!CAL_WORKDAY"]).toBe(0.00125);
    const cleared = once({}, { ...input, manual: new Map([[date, { overtimeMinutes: 0 }]]) });
    expect(cleared.result?.overtimeSpans).toEqual([]);
  });

  it("clips at the preceding overnight shift even for a one-day recalculation", () => {
    const day = run({from:date,to:date,assignments:new Map([["2026-10-20","night"],[date,null]]),...requests(["05:00","07:00"])})[0];
    expect(day.result).toMatchObject({overtimeMinutes:60,overtimeByKind:{restDay:60}});
  });

  it("keeps second precision in the shift snapshot, including grace, manual and minute modes", () => {
    const punches = [new Date(+clock("08:05")+12000),new Date(+clock("17:00")-17000)];
    const settings = {...policy,lateEarlyUnit:"second" as const,lateGraceMinutes:5,lateCountMode:"excess" as const};
    const day = once({}, {policy:settings,punches});
    expect(day.shiftParts?.[0]).toMatchObject({lateMinutes:1,lateSeconds:12,earlyMinutes:1,earlySeconds:17});
    expect(once({}, {policy:settings,punches,manual:new Map([[date,{lateMinutes:2}]])}).shiftParts?.[0])
      .toMatchObject({lateSeconds:120,earlySeconds:17});
    expect(once({}, {punches}).result).toMatchObject({lateMinutes:5,earlyMinutes:0});
  });

  it("adds seconds per part without rounding each violation up to a whole minute", () => {
    const day = once({midShiftLateEarly:true,midShiftPunchRequired:true}, {policy:{...policy,lateEarlyUnit:"second"},
      punches:[new Date(+clock("08:00")+7000),clock("12:00"),new Date(+clock("13:00")+11000),clock("17:00")]});
    expect(day.shiftParts?.[0]).toMatchObject({lateSeconds:18,earlySeconds:0});
  });
});

it("AT-22 counts a paid window once across a fixed extension, midnight and a request", () => {
  const date = "2026-10-21", next = "2026-10-22";
  const scheduled = shift("ot", 480, 1020, {
    overtimeSegments: [{startMinute:1320, endMinute:120, nextDay:false, mode:"work", workUnits:null}]
  });
  const inputs = {
    from: date, to: next, shifts: new Map([["ot", scheduled]]),
    assignments: new Map([[date, "ot"], [next, null]]),
    overtimeWindows: new Map([
      [date, [{start:vn(date,"21:00"),end:vn(next,"00:00")}]],
      [next, [{start:vn(next,"00:00"), end:vn(next,"02:00")}]]
    ]),
    overtime: new Map([[date,180],[next,120]])
  };
  const days = run({...inputs, punches:[vn(date,"08:00"),vn(next,"01:30")]});
  expect(days.map(d => d.result?.overtimeMinutes)).toEqual([180,120]);
  expect(days[0].result?.overtimeByKind).toMatchObject({normalDay:60,normalNight:120});
  expect(days[1].result?.overtimeByKind).toMatchObject({restNight:120});
  // Without physical presence the request is the only source of payable hours.
  expect(run(inputs).map(d => d.result?.overtimeMinutes)).toEqual([180,120]);
});

describe("AT-22/27/28 fixed shifts before template rounding", () => {
  const date = "2026-10-21";
  const at = (clock: string) => new Date(date + "T" + clock + "+07:00");
  function calculate(times: string[], options: Partial<EmployeeDaysInput> = {}) {
    const day = run({ from: date, to: date, punches: times.map(at), ...options })[0];
    const source = templateSourceDay({
      ...day.result!, policySnapshot: JSON.parse(JSON.stringify({ shiftParts: day.shiftParts }))
    }, date, new Map([["hc", shifts.get("hc") as unknown as Shift]]), [], {}, TZ);
    const formulas = compileTemplateFormulas([
      ["DAY_INPUT", "ROUND(WORKDAY,4)"], ["HOUR_INPUT", "ROUND(WORKHOUR,4)"],
      ["CAL_WORKDAY", "ROUND(WORKDAY,2)"], ["RESTORED", "ROUND(WORKDAY+LATE_MINUTE/60/TOTAL_HOUR,2)"]
    ].map(([key, expression]) => ({ scope: "SHIFTS" as const, key, expression, label: key,
      kind: key === "CAL_WORKDAY" ? "formula" as const : "column" as const,
      result: "number" as const, personal: true, company: true, description: "" })));
    const result = evaluateTemplateFormulas(formulas, [{ date, source }], [date]);
    expect(result.issues).toEqual([]);
    return { stored: day.result!, values: result.days[0].columns };
  }

  it.each([["08:01:00", 0.9979, 7.9833], ["08:02:00", 0.9958, 7.9667]] as const)(
    "matches the eight-hour Trial 545 shift at %s", (clock, units, hours) => {
      const { stored, values } = calculate([clock, "17:10:00"]);
      expect(stored.workUnits).toBe(1);
      expect(values).toMatchObject({ "SHIFTS!DAY_INPUT": units, "SHIFTS!HOUR_INPUT": hours });
    }
  );

  it("keeps seconds through the last ROUND and leaves restoration to the formula", () => {
    const { stored, values } = calculate(["08:02:45", "17:00:00"]);
    expect(stored).toMatchObject({ workedMinutes: 477, lateMinutes: 2 });
    expect(values).toMatchObject({ "SHIFTS!CAL_WORKDAY": 0.99, "SHIFTS!RESTORED": 1 });
    const early = calculate(["07:58:00", "16:57:31"]);
    expect(early.stored).toMatchObject({ workedMinutes: 478, earlyMinutes: 2 });
    expect(early.values).toMatchObject({ "SHIFTS!CAL_WORKDAY": 0.99 });
  });

  it("counts only missed scheduled time, excluding the union of leave, absence and lunch", () => {
    const window = (from: string, to: string) => ({ start: at(from), end: at(to) });
    expect(calculate(["12:35", "17:00"]).stored.lateMinutes).toBe(240);
    expect(calculate(["08:00", "12:35"]).stored.earlyMinutes).toBe(240);
    const overrides = {
      absences: new Map([[date, [{ ...window("11:00", "13:10"), counted: false }]]]),
      leave: new Map([[date, { paidUnits: 0.25, unpaidUnits: 0, windows: [window("10:00", "12:00")] }]])
    };
    expect(calculate(["13:15:45", "17:00"], overrides).stored.lateMinutes).toBe(125);
    expect(calculate(["13:15:45", "17:00"], { ...overrides, policy: { ...policy, lateEarlyUnit: "second" } })
      .stored.lateSeconds).toBe(125 * 60 + 45);
  });

  it("preserves paid holiday credit alongside attendance", () => {
    const holidays = new Map([[date, { type: "company_off" as const, paid: true }]]);
    const day = calculate(["08:00", "17:00"], { holidays });
    expect(day.stored.paidLeaveUnits).toBe(1);
    expect(day.values?.["SHIFTS!DAY_INPUT"]).toBe(2);
  });

  it("adds fractional paid leave before rounding and honours explicit overrides", () => {
    const times = ["08:00", "17:00"];
    const leave = new Map([[date, { paidUnits: 0.375, unpaidUnits: 0, windows: [{ start: at("14:00"), end: at("17:00") }] }]]);
    expect(calculate(times, { leave }).values?.["SHIFTS!CAL_WORKDAY"]).toBe(1);
    expect(calculate(times, { manual: new Map([[date, { workUnits: 0.7 }]]) }).values?.["SHIFTS!DAY_INPUT"]).toBe(0.7);
    for (const setting of [{ workUnitMode: "presence" as const }, { workUnitRoundingHundredths: 25 }]) {
      expect(calculate(["08:20", "17:00"], { policy: { ...policy, ...setting } }).values?.["SHIFTS!DAY_INPUT"]).toBe(1);
    }
  });
});

describe("AT-22/27 and LV-17 — distinguish source data from company formula choices", () => {
  const date = "2026-10-21";
  const clock = (time: string) => vn(date, time);
  function dayWithAbsence(start: string, end: string, counted: boolean, extra: Partial<EmployeeDaysInput> = {}) {
    return run({
      from: date, to: date, punches: [clock("08:00"), clock("17:30")],
      absences: new Map([[date, [{ start: clock(start), end: clock(end), counted }]]]), ...extra
    })[0].result!;
  }

  it.each([["14:00", 420], ["14:30", 390]] as const)(
    "keeps morning work when unpaid time starts at the end of lunch and ends at %s", (end, worked) => {
      expect(dayWithAbsence("13:00", end, false).workedMinutes).toBe(worked);
    }
  );

  it("applies the approved paid flag of each interval even if the last punch follows the shift", () => {
    const morning = { start: clock("08:00"), end: clock("08:30"), counted: true };
    for (const counted of [false, true]) {
      const evening = { start: clock("16:00"), end: clock("17:00"), counted };
      const day = run({ from: date, to: date, punches: [clock("08:10"), clock("17:30")],
        absences: new Map([[date, [morning, evening]]]) })[0];
      expect(day.result).toMatchObject({ lateMinutes: 0, workedMinutes: counted ? 480 : 420 });
    }
  });

  it("deducts only the part of an unpaid window inside the assigned shift", () => {
    const settings = { shifts: new Map([["hc", shift("hc", 570, 1320,
      { workUnits: 1.5, breakStartMinute: 780, breakEndMinute: 810 })]]),
      punches: [clock("09:30"), clock("22:00")] };
    expect(dayWithAbsence("07:30", "12:00", false, settings)).toMatchObject({ workedMinutes: 570, workUnits: 1.19 });
    expect(dayWithAbsence("07:30", "12:00", true, settings)).toMatchObject({ workedMinutes: 720, workUnits: 1.5 });
  });

  it("distinguishes independent shift windows from a day with one owner per punch", () => {
    const limits = { workUnits: 0.5, punchWindowBeforeMinutes: 120, punchWindowAfterMinutes: 240 };
    const two = new Map([["am", shift("am", 570, 810, limits)], ["pm", shift("pm", 1080, 1320, limits)]]);
    const punches = ["09:33", "12:48", "16:59", "22:01"].map(clock);
    const compute = (shiftIds: string[]) => run({ from: date, to: date, shifts: two, punches,
      planned: new Map([[date, { shiftIds, kind: "shifts", title: "QA", planId: "two", autoAttendance: false }]]) })[0];
    const together = compute(["am", "pm"]);
    expect(together.result).toMatchObject({ earlyMinutes: 42, lateMinutes: 3 });
    expect(together.punchCount).toBe(4);
    expect(compute(["am"]).result?.checkOut).toEqual(clock("16:59"));
    expect(compute(["pm"]).result?.checkIn).toEqual(clock("16:59"));
  });
});

describe("AT-22/27 Trial 552, approved unpaid absence at the end of lunch", () => {
  const roster = shift("hc", 510, 1080, { breakStartMinute: 750, breakEndMinute: 840 });
  const catalog = new Map([["hc", roster as CalcShift & Shift]]);
  const cases = [
    { date: "2026-12-15", start: "13:59", registered: 61, effective: "14:00", minutes: 420, off: 1, units: 0.875 },
    { date: "2026-12-16", start: "14:00", registered: 60, effective: "14:00", minutes: 420, off: 1, units: 0.875 },
    { date: "2026-12-17", start: "14:01", registered: 59, effective: "14:01", minutes: 421, off: 0.99, units: 0.8771 }
  ];

  it.each([...cases.map(row => ({ ...row, out: "18:00" })), { ...cases[1], out: "19:18" }])("retains morning work for $start with checkout $out", row => {
    const { date, start, minutes, units } = row;
    const day = run({
      from: date, to: date, shifts: catalog,
      punches: [vn(date, "08:30"), vn(date, row.out)],
      absences: new Map([[date, [{ start: vn(date, start), end: vn(date, "15:00"), counted: false }]]])
    })[0];
    expect(day.result).toMatchObject({ workedMinutes: minutes, lateMinutes: 0, earlyMinutes: 0 });
    expect(day.shiftParts?.[0].unpaidAbsenceMinutes).toBe(480 - minutes);
    const record = { ...day.result!, policySnapshot: { ...day.policy, shiftParts: day.shiftParts } };
    const schedule = { requiredMinutes: 480, workUnits: 1 };
    expect(automaticReportUnits(record, schedule)).toBe(units);
    expect(automaticReportUnits({ ...record, flags: [...record.flags, "manual"] }, schedule)).toBe(record.workUnits);
    expect(automaticReportUnits({ ...record, workUnits: 0.5 }, schedule)).toBe(0.5);
    const source = templateSourceDay(record, date, catalog, [], {}, TZ);
    const values = source.policySnapshot.shiftParts[0].templateValues;
    expect(values.WORKDAY).toBeCloseTo(units, 4);
    expect(values.WORKHOUR).toBeCloseTo(minutes / 60, 6);
    expect(values.OFF_TIME).toBe(row.off);
  });

  it("preserves seconds through the company formula when the punches do not span the entire shift", () => {
    const date = cases[1].date;
    const checkIn = new Date(+vn(date, "08:30") + 55_000);
    const day = run({
      from: date, to: date, shifts: catalog, punches: [checkIn, vn(date, "19:18")],
      absences: new Map([[date, [{ start: vn(date, "14:00"), end: vn(date, "15:00"), counted: false }]]])
    })[0];
    const record = { ...day.result!, policySnapshot: { ...day.policy, shiftParts: day.shiftParts } };
    expect(automaticReportUnits(record, { requiredMinutes: 480, workUnits: 1 })).toBe(record.workUnits);
    const source = templateSourceDay(record, date, catalog, [], {}, TZ);
    const values = source.policySnapshot.shiftParts[0].templateValues;
    expect(values.WORKMINUTE).toBeCloseTo(420 - 55 / 60, 6);
    expect(values.WORKDAY).toBeCloseTo((420 - 55 / 60) / 480, 6);
  });

  it("exports the effective absence separately from the registered interval and exact work minutes", async () => {
    const dates = cases.map(row => row.date);
    const ranges = cases.map(({date, start, registered}) => ({
      date, fromTime: start, toTime: "15:00", minutes: registered, kind: "personal"
    }));
    const request = { findMany: jest.fn().mockResolvedValue([{ requesterId: "qa", type: "absence", payload: { ranges } }]) };
    const days = run({
      from: dates[0], to: dates[2], shifts: catalog,
      punches: dates.flatMap(date => [vn(date, "08:30"), vn(date, "18:00")]),
      absences: new Map(cases.map(({date, start}) =>
        [date, [{ start: vn(date, start), end: vn(date, "15:00"), counted: false }]]))
    });
    const records = days.map(day => ({ ...day.result!, employeeId: "qa", workDate: new Date(day.workDate),
      policySnapshot: JSON.parse(JSON.stringify({ ...day.policy, shiftParts: day.shiftParts })) }));
    const windows = templateRequestWindows(records, catalog);
    const extra = await loadTemplateExtraSources({request} as never, ["qa"], dates[0], dates[2], dates[2],
      TZ, new Set(["MEETINGS"]), windows);
    const cells = records.map((record, i) => {
      const workUnits = automaticReportUnits(record, { requiredMinutes: 480, workUnits: 1 });
      const snapshot = record.policySnapshot;
      const policySnapshot = { ...snapshot, shiftParts: [{ ...snapshot.shiftParts[0], workUnits }] };
      return { date: dates[i], source: templateSourceDay({ ...record, workUnits, policySnapshot }, dates[i], catalog, [], {}, TZ) };
    });
    let save!: ReturnType<typeof calculationWorkbook>;
    const result = evaluateTemplateFormulas([], cells, dates, undefined, {}, extra.get("qa"),
      trace => { save = calculationWorkbook(trace); });
    expect(result.issues).toEqual([]);
    expect(result.days.map(day => day.values?.CAL_WORKDAY)).toEqual(cases.map(row => row.units));
    expect(result.month.CAL_WORKDAY).toBe(2.6271);
    const book = new Workbook();
    await book.xlsx.load(Uint8Array.from(await save()).buffer);
    for (const [index, row] of cases.entries()) {
      expect(extra.get("qa")!.get(row.date)!.MEETINGS![0]).toMatchObject({
        START: row.effective, TIME_START: row.date + " " + row.effective + ":00", END: "15:00",
        APPROVED_MINUTE: row.registered, APPROVED_HOUR: row.registered / 60, OFF_HOUR: row.off
      });
      const number = index + 2;
      const shifts = book.getWorksheet("SHIFTS")!;
      expect(shifts.getCell("AF" + number).value).toBe(row.minutes);
      expect(shifts.getCell("AG" + number).value).toBe(row.units);
      expect(shifts.getCell("AO" + number).value).toBe(row.off);
      expect(book.getWorksheet("MEETINGS")!.getCell("E" + number).value).toBe(row.off);
    }
  });
});

describe("AT-22/27 Trial 552, unpaid absence requiring punches after lunch", () => {
  const date = "2026-12-02";
  const clock = (time: string) => vn(date, time);
  const catalog = new Map([["hc", shift("hc", 510, 1080, {
    breakStartMinute: 750, breakEndMinute: 840
  }) as CalcShift & Shift]]);
  const absence = { start: clock("14:00"), end: clock("15:00"), counted: false, requiresPunches: true };
  const calculate = (extra: Partial<EmployeeDaysInput>) => run({
    from: date, to: date, shifts: catalog,
    punches: [clock("08:30"), clock("18:00")],
    absences: new Map([[date, [absence]]]), ...extra
  })[0];

  it.each([
    { middle: [], end: "15:00", minutes: 180 },
    { middle: [["15:00", "in"]], end: "15:00", minutes: 180 },
    { middle: [["14:00", "in"]], end: "15:00", minutes: 180 },
    { middle: [["12:30", "in"], ["15:00", "in"]], end: "15:00", minutes: 180 },
    { middle: [["12:30", "out"]], end: "15:00", minutes: 420 },
    { middle: [["12:30", "out"], ["15:00", "in"]], end: "15:00", minutes: 420 },
    { middle: [["12:00", "out"]], end: "15:00", minutes: 390 },
    { middle: [], end: "15:30", minutes: 150 },
    { middle: [["14:00", "out"]], end: "15:30", minutes: 390 },
    { middle: [["16:30", "out"]], end: "15:30", minutes: 390 }
  ] as const)("counts $minutes minutes for $middle with an absence until $end", ({ middle, end, minutes }) => {
    const punches = [clock("08:30"), ...middle.map(([time]) => clock(time)), clock("18:00")];
    const day = calculate({
      punches,
      punchDirections: new Map<number, "in" | "out">(middle.map(([time, direction]) => [+clock(time), direction])),
      absences: new Map([[date, [{ ...absence, end: clock(end) }]]])
    });
    expect(day.result).toMatchObject({ checkIn: punches[0], checkOut: punches.at(-1), workedMinutes: minutes,
      lateMinutes: 0, earlyMinutes: 0 });
    expect(day.punchCount).toBe(punches.length);
    const record = { ...day.result!, policySnapshot: { ...day.policy, shiftParts: day.shiftParts } };
    expect(automaticReportUnits(record, { requiredMinutes: 480, workUnits: 1 })).toBe(minutes / 480);
    const values = templateSourceDay(record, date, catalog, [], {}, TZ).policySnapshot.shiftParts[0].templateValues;
    expect(values).toMatchObject({ OFF_TIME: end === "15:00" ? 1 : 1.5, WORKMINUTE: minutes, WORKDAY: minutes / 480 });
  });

  it.each([
    { arrival: -159, end: "15:30", minutes: 150, units: 0.31 },
    { arrival: 55, end: "15:00", minutes: 180, units: 0.38 }
  ])("retains only post-absence time with a late checkout and no inner punch until $end", ({arrival, end, minutes, units}) => {
    const day = calculate({
      punches: [new Date(+clock("08:30") + arrival * 1000), clock("19:18")],
      absences: new Map([[date, [{ ...absence, end: clock(end) }]]])
    });
    expect(day.result).toMatchObject({ workedMinutes: minutes, workUnits: units, outsideShiftMinutes: arrival < 0 ? 81 : 78,
      templateWorkSpans: [{ start: clock(end).toISOString(), end: clock("18:00").toISOString() }] });
  });

  it("preserves HR corrections, unknown middle direction and unrelated absence settings", () => {
    expect(calculate({ manual: new Map([[date, { workedMinutes: 375, workUnits: 0.78 }]]) }).result)
      .toMatchObject({ workedMinutes: 375, workUnits: 0.78 });
    expect(calculate({ punches: ["08:30", "12:30", "18:00"].map(clock) }).result?.workedMinutes).toBe(420);
    for (const other of [{ requiresPunches: false }, { start: clock("13:59") }, { start: clock("14:01") }]) {
      const result = calculate({ absences: new Map([[date, [{ ...absence, ...other }]]]) }).result;
      expect(result?.workedMinutes).toBe(other.start?.getTime() === +clock("14:01") ? 421 : 420);
    }
  });
});

it("AT-38 Trial 1097 uses noon even with an unlabelled 11:40 punch, without attending the second shift", () => {
  const date = "2026-12-21";
  const plan = { shiftIds: ["am", "pm"], title: "QA", planId: "qa", kind: "shifts" as const, autoAttendance: false };
  const input: Partial<EmployeeDaysInput> = {
    from: date, to: date, now: +vn(date, "20:00"), positionId: "qa",
    planned: new Map([[date, plan]]),
    shifts: new Map([
      ["am", shift("am", 480, 720, { workUnits: 0.5, autoCheckoutPositionIds: ["qa"] })],
      ["pm", shift("pm", 900, 1140, { workUnits: 0.5 })],
    ]),
  };
  const arrival = vn(date, "08:10"), early = vn(date, "11:40");
  for (const punches of [[arrival], [arrival, early]]) {
    const day = run({ ...input, punches })[0];
    expect(day.punchCount).toBe(punches.length);
    expect(day.shiftParts?.[0]).toMatchObject({
      checkIn: arrival.toISOString(), checkOut: vn(date, "12:00").toISOString(),
      workedMinutes: 230, lateMinutes: 10, earlyMinutes: 0, flags: expect.arrayContaining(["auto_checkout"]),
    });
    const actual = day.shiftParts?.[0].templateShiftSource?.original.templateActual;
    expect(actual?.units.toFixed(4)).toBe("0.4792");
    expect(((actual?.minutes ?? 0) / 60).toFixed(4)).toBe("3.8333");
    expect(day.shiftParts?.[1]).toMatchObject({ workedMinutes: 0, checkIn: null, checkOut: null });
    expect(day.result?.workedMinutes).toBe(230);
  }
  for (const changes of [{ positionId: "other" }, { now: +vn(date, "11:59") }]) {
    expect(run({ ...input, ...changes, punches: [arrival, early] })[0].shiftParts?.[0].workedMinutes).toBe(210);
  }
  const later = vn(date, "12:10");
  expect(run({ ...input, punches: [arrival, later] })[0].shiftParts?.[0].checkOut).toBe(later.toISOString());
});

it("AT-38 does not synthesize a position checkout over two pairs with an explained last exit", () => {
  const date = "2026-12-21";
  const punches = ["08:10", "09:30", "10:00"].map(time => vn(date, time));
  const exit = vn(date, "11:40");
  const [day] = run({
    from: date, to: date, positionId: "qa", now: +vn(date, "20:00"),
    planned: new Map([[date, {
      shiftIds: ["am"], title: "QA", planId: "qa", kind: "shifts" as const, autoAttendance: false,
    }]]),
    shifts: new Map([["am", shift("am", 480, 720, { workUnits: 0.5, autoCheckoutPositionIds: ["qa"] })]]),
    punches,
    punchDirections: new Map([[+punches[0], "in"], [+punches[1], "out"], [+punches[2], "in"]]),
    explanations: new Map([[date, [exit]]]),
  });
  expect(day.punchCount).toBe(4);
  expect(day.result?.checkOut).toEqual(exit);
  expect(day.result?.flags).not.toContain("auto_checkout");
});

describe("AT-38 / LV-41 Trial 1097 on board 556", () => {
  const date = "2026-12-21";
  const staff = { departmentId: "qa", positionId: "role" };
  const day = (times: string[], changes: Partial<EmployeeDaysInput> = {}) => {
    const punches = times.map(t => vn(date, t));
    return run({
      ...staff, from: date, to: date, now: +vn(date, "20:00"),
      planned: new Map([[date, {
        shiftIds: ["am", "pm"], title: "QA", kind: "shifts", planId: "qa", autoAttendance: false,
      }]]),
      shifts: new Map([
        ["am", shift("am", 480, 720, { workUnits: 0.5, autoCheckoutPositionIds: ["role"] })],
        ["pm", shift("pm", 900, 1140, { workUnits: 0.5 })],
      ]),
      punches,
      punchDirections: new Map(punches.map((p, i) => [+p, i % 2 ? "out" as const : "in" as const])),
      ...changes,
    })[0];
  };
  const pair = ["08:30", "11:30"];
  const four = ["08:00", "09:30", "10:00", "11:30"];
  it.each([[pair, 210, "0.4375"], [four, 240, "0.5000"]] as const)(
    "uses scheduled checkout with directed punches %j", (times, minutes, units) => {
      const result = day([...times]);
      expect(result.punchCount).toBe(times.length);
      expect(result.shiftParts?.[0]).toMatchObject({
        checkOut: vn(date, "12:00").toISOString(), workedMinutes: minutes, earlyMinutes: 0,
        flags: expect.arrayContaining(["auto_checkout"]),
      });
      expect(result.shiftParts?.[0].templateShiftSource?.original.templateActual?.units.toFixed(4)).toBe(units);
      expect(result.shiftParts?.[1].workedMinutes).toBe(0);
    },
  );
  it("keeps non-target, future, explained, paired and later exits unchanged", () => {
    for (const change of [{ positionId: "other" }, { now: +vn(date, "11:59") },
      { explanations: new Map([[date, [vn(date, "11:45")]]]) }]) {
      expect(day(pair, change).result?.flags).not.toContain("auto_checkout");
    }
    expect(day(four, { policy: { ...policy, punchPairing: "pairs" } }).result?.workedMinutes).toBe(180);
    expect(day(["08:30", "12:10"]).result?.checkOut).toEqual(vn(date, "12:10"));
  });
  const window = (paid: boolean, startMinute = 480, endMinute = 720) => ({
    date: new Date(date), startMinute, endMinute, paid, departmentIds: ["qa"],
    positionIds: paid ? [] : ["role"], jobTitleIds: [],
  }) as unknown as Holiday;
  const paid = window(true), unpaid = window(false), shorter = window(false, 540, 660);
  it.each([
    [[unpaid], 0], [[paid], 240], [[unpaid, paid], 30], [[paid, unpaid], 30], [[paid, shorter], 120],
  ] as const)("combines matching hourly holidays case %#", (rows, minutes) => {
    const windows = partialWindows([...rows], staff, TZ);
    const result = day(pair, { absences: new Map([[date, windows]]) });
    expect(result.result?.workedMinutes).toBe(minutes);
    expect(result.shiftParts?.[1].workedMinutes).toBe(0);
    expect(partialWindows([...rows], { ...staff, departmentId: "other" }, TZ)).toHaveLength(0);
  });
  it("keeps ordinary unpaid absences separate from overlapping calendar entries", () => {
    const windows = [...partialWindows([paid], staff, TZ),
      { start: vn(date, "08:00"), end: vn(date, "10:00"), counted: false }];
    expect(day(pair, { absences: new Map([[date, windows]]) }).result?.workedMinutes).toBe(120);
  });
});

describe("AT-38 / LV-41 Trial 588, 21 December 2026", () => {
  const date = "2026-12-21";
  const stamp = (time: string) => vn(date, time);
  const shared = {
    from: date, to: date, now: +stamp("20:00"), positionId: "role", departmentId: "qa",
    planned: new Map([[date, {
      shiftIds: ["am", "pm"], title: "QA", kind: "shifts" as const, planId: "qa", autoAttendance: false,
    }]]),
    shifts: new Map([
      ["am", shift("am", 480, 720, { workUnits: 0.5, autoCheckoutPositionIds: ["role"] })],
      ["pm", shift("pm", 900, 1140)],
    ]),
  };
  const corrected = (times: string[], out: string, patch: Partial<EmployeeDaysInput> = {}) => {
    const punches = times.map(stamp);
    const exit = stamp(out);
    return run({
      ...shared, punches,
      punchDirections: new Map(punches.map((p, i) => [+p, i % 2 ? "out" as const : "in" as const])),
      explanations: new Map([[date, [exit]]]),
      explanationCheckouts: new Set([+exit]),
      ...patch,
    })[0];
  };
  const three = ["08:00", "09:30", "10:00"];
  it.each([3, 4])("keeps %i raw punches plus approved exit 323, and closes at noon", n => {
    const value = corrected([...three, "11:30"].slice(0, n), "11:45");
    expect(value.punchCount).toBe(n + 1);
    expect(value.shiftParts?.[0]).toMatchObject({
      checkIn: stamp("08:00").toISOString(), checkOut: stamp("12:00").toISOString(),
      workedMinutes: 240, workUnits: 0.5, flags: expect.arrayContaining(["auto_checkout", "explained"]),
    });
    expect(value.shiftParts?.[1].workedMinutes).toBe(0);
  });
  it("an approved exit alone never becomes an arrival", () => {
    const value = corrected([], "11:45");
    expect(value.punchCount).toBe(1);
    expect(value.shiftParts?.[0]).toMatchObject({
      checkIn: null, checkOut: stamp("12:00").toISOString(), workedMinutes: 0, workUnits: 0,
    });
  });
  it("preserves an actual later exit, manual or out-of-scope shift and non-exit corrections", () => {
    for (const patch of [
      { positionId: "different" }, { explanationCheckouts: new Set<number>() },
      { now: +stamp("11:59") }, { manual: new Map([[date, { workedMinutes: 120 }]]) },
      { policy: { ...policy, punchPairing: "pairs" as const } },
    ]) {
      expect(corrected(three, "11:45", patch).shiftParts?.[0].flags).not.toContain("auto_checkout");
    }
    expect(corrected(three, "12:10").shiftParts?.[0].checkOut).toBe(stamp("12:10").toISOString());
  });
  it.each([[true, 1.5], [false, 0]] as const)("uses the first applicable full-day event when paid is %s", (paid, units) => {
    const event = (isPaid: boolean, order: number) => ({
      id: isPaid ? "133" : "132", date: new Date(date), type: "company_off", paid: isPaid,
      departmentIds: ["qa"], positionIds: isPaid ? [] : ["role"], jobTitleIds: [], annual: false,
      startMinute: null, endMinute: null, exceptional: false, createdAt: new Date(1000 * order),
    }) as unknown as Holiday;
    const days = expandCalendar([event(!paid, 2), event(paid, 1)], date, date);
    const holidays = dayMap(days, shared);
    expect(holidays.get(date)?.paid).toBe(paid);
    expect(run({ ...shared, holidays })[0].result?.paidLeaveUnits).toBe(units);
    expect(dayMap(days, { ...shared, positionId: "different" }).get(date)?.paid).toBe(true);
    expect(dayMap(days, { ...shared, departmentId: "different" }).size).toBe(0);
  });
});

describe("AT-22 / LV-17 · Trial 553, 29 December, 08:00–09:00 paid absence", () => {
  const date = "2026-12-29";
  const time = (clock: string) => vn(date, clock);
  const absences = new Map([[date, [{ start: time("08:00"), end: time("09:00"), counted: true }]]]);
  const base = { from: date, to: date, now: +time("18:00") };

  it("returns to absent when the approval is withdrawn", () => {
    expect(run(base)[0].result).toMatchObject({ status: "absent", workedMinutes: 0, workUnits: 0 });
  });

  it.each([
    { punches: [], early: 0, events: 0, status: "on_time" },
    { punches: [time("08:00"), time("09:00")], early: 420, events: 1, status: "early_leave" }
  ])("distinguishes time credit from a real departure ($status) in the day and fine formulas", ({ punches, early, events, status }) => {
    const day = run({ ...base, absences, punches })[0];
    expect(day.punchCount).toBe(punches.length);
    expect(day.result).toMatchObject({
      status, checkIn: punches[0] ?? null, checkOut: punches[1] ?? null,
      workedMinutes: 60, workUnits: 0.13, templateActual: { minutes: 60, units: 0.125 },
      lateMinutes: 0, earlyMinutes: early, flags: expect.arrayContaining(["absence"])
    });
    expect(day.shiftParts).toMatchObject([{ status, lateMinutes: 0, earlyMinutes: early }]);
    const raw = { ...day.result!, policySnapshot: { templateSourceVersion: 1, shiftParts: day.shiftParts } };
    const source = templateSourceDay(raw, date, new Map([["hc", shifts.get("hc") as unknown as Shift]]), [], {}, TZ);
    const fine = {
      scope: "SHIFTS", key: "CAL_FINE_SOON", label: "QA", kind: "formula", expression: "=SOON_MINUTE*2000",
      result: "number", personal: true, company: true, description: ""
    } as const;
    for (const rows of [[], [fine]]) {
      let trace!: CalculationTrace;
      const result = evaluateTemplateFormulas(compileTemplateFormulas(rows), [{ date, source }], [date],
        undefined, {}, new Map(), value => { trace = value; });
      const amount = rows.length ? early * 2000 : 0;
      expect(trace.read("SHIFTS", 0, "SOON_MINUTE")).toBe(early);
      expect(trace.read("DATES", 0, "CAL_WORKDAY")).toBe(0.125);
      expect(trace.read("DATES", 0, "CAL_WORKHOUR")).toBe(1);
      expect(trace.read("MONTH", 0, "SOON_MINUTE")).toBe(early);
      expect(trace.read("MONTH", 0, "SOON")).toBe(events);
      expect(trace.read("MONTH", 0, "CAL_FINE_SOON")).toBe(amount);
      expect(trace.read("MONTH", 0, "CAL_FINE")).toBe(amount);
      expect(result.issues).toEqual([]);
    }
  });
});

describe("AT-11 / AT-27 · Trial 553, JGA after 17:00", () => {
  type Punch = [string, "in" | "out"];
  const date = "2026-12-25";
  const catalog = new Map([["hc", shifts.get("hc") as CalcShift & Shift]]);
  const reentry: Punch[] = [["08:09", "in"], ["11:30", "out"], ["13:30", "in"]];
  const full: Punch[] = [...reentry, ["16:49", "out"]];
  const calculate = (logs: Punch[], at = "17:00", extra: Partial<EmployeeDaysInput> = {}) => run({
    from: date, to: date, now: +vn(date, at), shifts: catalog,
    punches: logs.map(([time]) => vn(date, time)),
    punchDirections: new Map(logs.map(([time, dir]) => [+vn(date, time), dir])), ...extra
  })[0];
  const report = (logs: Punch[], formulas: ReturnType<typeof compileTemplateFormulas> = [], reason = "") => {
    const day = calculate(logs);
    const values = clockDetails(logs.map(([TIME, DIRECTION]) => ({ TIME, DIRECTION, REASON: reason })), date, []);
    const raw = { ...day.result!, policySnapshot: { shiftParts: day.shiftParts } };
    const source = templateSourceDay(raw, date, catalog, [], values, TZ);
    let trace!: CalculationTrace;
    const sheet = evaluateTemplateFormulas(formulas, [{ date, source, values }], [date], undefined, {}, new Map(),
      captured => { trace = captured; });
    expect(sheet.issues).toEqual([]);
    return { sheet, trace, day: day.result! };
  };

  it.each<{ logs: Punch[]; first: string; last: string; status: string }>([
    { logs: [["08:09", "in"]], first: "08:09", last: "", status: "missing_checkout" },
    { logs: [["14:48", "in"]], first: "14:48", last: "", status: "missing_checkout" },
    { logs: [["16:49", "out"]], first: "", last: "16:49", status: "missing_checkin" },
    { logs: [["09:00", "out"]], first: "", last: "09:00", status: "missing_checkin" },
    { logs: [["08:09", "in"], ["11:03", "in"]], first: "08:09", last: "", status: "missing_checkout" },
    { logs: [["16:49", "out"], ["16:57", "out"]], first: "", last: "16:57", status: "missing_checkin" },
    { logs: [], first: "", last: "", status: "absent" }
  ])("separates missing edges from counted violations for $logs", ({ logs, first, last, status }) => {
    const { sheet, trace, day } = report(logs);
    expect(day).toMatchObject({ status, workedMinutes: 0, workUnits: 0, lateMinutes: 0, earlyMinutes: 0 });
    expect(day.checkIn).toEqual(first ? vn(date, first) : null);
    expect(day.checkOut).toEqual(last ? vn(date, last) : null);
    expect(["NO_CHECKIN", "NO_CHECKOUT", "NO_CHECKINOUT", "LEAVE_NOREASON", "NO_CHECKINOUT_NUMBER"]
      .map(key => trace.read("SHIFTS", 0, key))).toEqual([+!first, +!last, 1, +!logs.length, 0]);
    expect(trace.read("DATES", 0, "NO_CHECKINOUT")).toBe(0);
    expect(sheet.figure("NO_CHECKINOUT")).toBe(0);
    expect(sheet.figure("CAL_FINE")).toBe(0);
  });

  it("settles the last actual exit only at shift end and keeps the later raw arrival", () => {
    expect(calculate(reentry, "16:59").result).toMatchObject({
      status: "pending", checkOut: null, workedMinutes: 201, earlyMinutes: 0
    });
    const { day, trace } = report(reentry);
    expect(day).toMatchObject({ checkIn: vn(date, "08:09"), checkOut: vn(date, "11:30"),
      workedMinutes: 201, lateMinutes: 9, earlyMinutes: 270, status: "late_and_early" });
    expect(day.flags).not.toContain("needs_explanation");
    expect(trace.read("DATES", 0, "CHECK_END")).toBe(date + " 13:30:00");
    expect(trace.read("SHIFTS", 0, "TIMECHECKOUT")).toBe("11:30:00");
    expect(trace.read("SHIFTS", 0, "NO_CHECKINOUT")).toBe(0);
    expect(trace.read("DATES", 0, "CAL_WORKDAY")).toBeCloseTo(201 / 480, 5);
    expect(trace.read("MONTH", 0, "CAL_FINE")).toBe(0);
  });

  it("uses the first and last directed punches, or both intervals when pairing is required", () => {
    const { day, trace } = report(full);
    expect(day).toMatchObject({ checkIn: vn(date, "08:09"), checkOut: vn(date, "16:49"),
      workedMinutes: 460, lateMinutes: 9, earlyMinutes: 11 });
    expect(trace.read("MONTH", 0, "CAL_WORKDAY")).toBeCloseTo(0.9583, 4);
    expect(trace.read("MONTH", 0, "CAL_FINE")).toBe(0);
    expect(calculate(full, "17:01", { policy: { ...policy, punchPairing: "pairs" } }).result?.workedMinutes).toBe(400);
    expect(calculate(reentry, "17:01", { policy: { ...policy, punchPairing: "pairs" } }).result)
      .toMatchObject({ status: "missing_checkout", earlyMinutes: 0, checkOut: null });
    expect(calculate(reentry, "17:01", { manual: new Map([[date, { checkOut: vn(date, "16:55"), checkIn: vn(date, "08:00") }]]) }).result)
      .toMatchObject({ checkOut: vn(date, "16:55"), earlyMinutes: 5 });
  });

  it.each([["in", "14:48"], ["out", "08:11"]])("preserves a lone approved %s even near the opposite endpoint", (direction, time) => {
    const stamp = vn(date, time), arrival = direction === "in";
    const extra = {
      explanations: new Map([[date, [stamp]]]),
      explanationCheckins: new Set(arrival ? [+stamp] : []),
      explanationCheckouts: new Set(arrival ? [] : [+stamp])
    };
    expect(calculate([], "18:00", extra).result).toMatchObject({
      checkIn: arrival ? stamp : null, checkOut: arrival ? null : stamp,
      status: arrival ? "missing_checkout" : "missing_checkin", workedMinutes: 0, earlyMinutes: 0, lateMinutes: 0
    });
    // A real event with a direction wins over an explanation at the identical instant.
    const collision = calculate([[time, arrival ? "out" : "in"]], "18:00", extra);
    expect(collision.punchCount).toBe(1);
    expect(collision.result).toMatchObject({ checkIn: arrival ? null : stamp, checkOut: arrival ? stamp : null });
  });

  it("keeps the actual checkout and the last raw event distinct in the calculation workbook", async () => {
    const { trace } = report(reentry);
    const book = new Workbook();
    await book.xlsx.load(Uint8Array.from(await calculationWorkbook(trace)()).buffer);
    const shiftsSheet = book.getWorksheet("SHIFTS")!;
    const datesSheet = book.getWorksheet("DATES")!;
    const month = book.getWorksheet("MONTH")!;
    expect(["AM", "AN", "AF", "AG", "AP", "AR"].map(col => shiftsSheet.getCell(col + "2").value))
      .toEqual(["08:09:00", "11:30:00", 201, 0.4188, 9, 270]);
    expect(datesSheet.getCell("X2").value).toBe(date + " 13:30:00");
    expect(datesSheet.getCell("AD2").result).toBe(0);
    expect(month.getCell("B123").result).toBe(0);
    expect(month.getCell("B125").result).toBe(0.4188);
    expect(month.getCell("B149").result).toBe(0);
    expect(trace.read("MONTH", 0, "CAL_WORKDAY")).toBe(0.41875);
  });

  it("caches the sum of the exported shift cells without rounding an override", async () => {
    const cells = ["2026-12-24", date].map(workDate => {
      const logs = reentry.map(([time]) => vn(workDate, time));
      const day = run({
        from: workDate, to: workDate, now: +vn(workDate, "17:01"), shifts: catalog, punches: logs,
        punchDirections: new Map(logs.map((log, index) => [+log, reentry[index][1]]))
      })[0];
      const raw = { ...day.result!, policySnapshot: { shiftParts: day.shiftParts } };
      return { date: workDate, source: templateSourceDay(raw, workDate, catalog, [], {}, TZ) };
    });
    const formulas = compileTemplateFormulas([{ key: "CAL_WORKHOUR", expression: "=3.123456", scope: "SHIFTS",
      kind: "formula", label: "QA", description: "", personal: true, company: true, result: "number" }]);
    let save!: ReturnType<typeof calculationWorkbook>;
    const result = evaluateTemplateFormulas(formulas, cells, cells.map(cell => cell.date), undefined, {}, new Map(),
      trace => { save = calculationWorkbook(trace); });
    const book = new Workbook();
    await book.xlsx.load(Uint8Array.from(await save()).buffer);
    expect(result.month.CAL_WORKDAY).toBe(0.8375);
    expect(book.getWorksheet("MONTH")!.getCell("B125").result).toBe(0.8376);
    expect(book.getWorksheet("MONTH")!.getCell("B126").result).toBe(6.246912);
  });

  it("charges only the declared NO_FINGER reason and respects a configured shift counter", () => {
    const formulas = compileTemplateFormulas([
      { key: "CAL_FINE_NO_CHECKINOUT", expression: '=IF(CHECKINOUT_REASON="NO_FINGER",50000,0)' },
      { key: "NO_CHECKINOUT_NUMBER", expression: '=IF(CHECKINOUT_REASON="NO_FINGER",1,0)' }
    ].map(row => ({ ...row, scope: "SHIFTS", kind: "formula", label: row.key, description: "",
      personal: true, company: true, result: "number" })));
    const unconfirmed = report([["14:48", "in"]], formulas).sheet;
    expect(unconfirmed.month.NO_CHECKINOUT).toBe(0);
    expect(unconfirmed.figure("CAL_FINE")).toBe(0);
    const declared = report([["14:48", "in"]], formulas, "NO_FINGER").sheet;
    expect(declared.month.NO_CHECKINOUT).toBe(1);
    expect(declared.figure("CAL_FINE")).toBe(50000);
  });

  it("honours configured fees and never turns an incomplete punch into an unexcused absence", () => {
    const rows = compileTemplateFormulas([
      ["SHIFTS", "CAL_FINE_LATE", "=LATE_MINUTE*2000"],
      ["SHIFTS", "CAL_FINE_SOON", "=SOON_MINUTE*2000"],
      ["SHIFTS", "CAL_FINE_LEAVE_NOREASON", "=LEAVE_NOREASON*200000"],
      ["DATES", "NO_CHECKINOUT", "=SUMIFS(SHIFTS!NO_CHECKINOUT,SHIFTS!DATE,DATE,SHIFTS!LEAVE_NOREASON,0)"],
      ["DATES", "CAL_FINE_NO_CHECKINOUT", "=NO_CHECKINOUT*50000"]
    ].map(([scope, key, expression]) => ({
      scope, key, expression, kind: "formula", label: key, description: "", personal: true, company: true, result: "number"
    })));
    for (const [logs, amount] of [[[], 200000], [[["14:48", "in"]], 50000], [[["09:00", "out"]], 50000],
      [reentry, 558000], [full, 40000]] as [Punch[], number][]) {
      const { sheet } = report(logs, rows);
      expect(sheet.figure("CAL_FINE")).toBe(amount);
      expect(sheet.figure("NO_CHECKINOUT")).toBe(Number(logs.length === 1));
    }
  });
});

describe("AT-11 / AT-13 · original punch directions", () => {
  const date = "2026-12-31";
  const time = (clock: string) => new Date(`${date}T${clock}+07:00`);
  const office = shift("hc", 510, 1080, { breakStartMinute: 720, breakEndMinute: 810 });
  const runDay = (logs: [string, ("in" | "out")?][], options: Partial<EmployeeDaysInput> = {}) => {
    const punches = logs.map(([clock]) => time(clock));
    return run({
      from: date, to: date, shifts: new Map([["hc", office]]), now: +time("14:57:36"), punches,
      punchDirections: new Map(logs.flatMap(([, dir], i) => dir ? [[+punches[i], dir] as const] : [])),
      ...options
    })[0];
  };

  it("keeps an afternoon In pending until the shift ends, including in the template", () => {
    const lateIn: [string, "in"] = ["14:48:16.743", "in"];
    const day = runDay([lateIn]);
    expect(day.punchCount).toBe(1);
    expect(day.result).toMatchObject({
      checkIn: time(lateIn[0]), checkOut: null, status: "pending", flags: ["shift_pending"],
      earlyMinutes: 0, lateMinutes: 0, workedMinutes: 0
    });
    expect(day.shiftParts).toMatchObject([{ checkIn: time(lateIn[0]).toISOString(), checkOut: null, status: "pending" }]);
    const source = templateSourceDay({ ...day.result!, policySnapshot: { shiftParts: day.shiftParts } },
      date, new Map([["hc", office as unknown as Shift]]), [], {}, TZ);
    expect(source.policySnapshot.shiftParts[0].templateValues).toMatchObject({ NO_CHECKIN: 0, NO_CHECKOUT: 0, NO_CHECKINOUT: 0 });
    const ended = { now: +time("18:00:00") };
    expect(runDay([lateIn], ended).result).toMatchObject({
      checkIn: time(lateIn[0]), checkOut: null, status: "missing_checkout", flags: ["needs_explanation"]
    });
    expect(runDay([lateIn, ["18:00:00", "out"]], ended).result).toMatchObject({
      checkIn: time(lateIn[0]), checkOut: time("18:00:00"), status: "late", earlyMinutes: 0
    });
  });

  it("never calls an early Out an arrival and still infers direction on unlabelled machines", () => {
    expect(runDay([["09:00:01", "out"]]).result).toMatchObject({
      checkIn: null, checkOut: time("09:00:01"), status: "missing_checkin"
    });
    expect(runDay([["13:15:00"]]).result?.checkIn).toEqual(time("13:15:00"));
    expect(runDay([["13:15:01"]]).result?.checkOut).toEqual(time("13:15:01"));
  });

  it("keeps the completed first/last span when the latest punch is a re-entry", () => {
    const logs: [string, ("in" | "out")?][] = [
      ["08:29:54"], ["14:04:59", "in"], ["14:25:36", "out"], ["14:28:08", "out"], ["14:56:37", "in"]
    ];
    const day = runDay(logs);
    expect(day.punchCount).toBe(5);
    expect(day.result).toMatchObject({
      checkIn: time("08:29:54"), checkOut: null, status: "pending", earlyMinutes: 0,
      workedMinutes: runDay(logs.slice(0, -1)).result!.workedMinutes
    });
    expect(day.result!.workedMinutes).toBeGreaterThan(0);
    expect(day.result!.flags).not.toContain("needs_explanation");
    expect(runDay([...logs, ["18:00:00", "out"]], { now: +time("18:01:00") }).result)
      .toMatchObject({ checkOut: time("18:00:00"), workedMinutes: 480, status: "on_time" });
  });

  it.each(["first_last", "pairs"] as const)("does not fabricate opposite punches for duplicate directions (%s)", punchPairing => {
    const options = { policy: { ...policy, punchPairing } };
    expect(runDay([["08:30:00", "in"], ["14:00:00", "in"]], options).result)
      .toMatchObject({ checkIn: time("08:30:00"), checkOut: null, status: "pending", workedMinutes: 0 });
    expect(runDay([["09:00:00", "out"], ["10:00:00", "out"]], options).result)
      .toMatchObject({ checkIn: null, checkOut: time("10:00:00"), status: "missing_checkin", workedMinutes: 0 });
    expect(runDay([["09:00:00", "out"], ["10:00:00", "in"]], options).result)
      .toMatchObject({ checkIn: time("10:00:00"), checkOut: null, workedMinutes: 0 });
  });

  it("preserves complete pairs, ignores duplicate In/Out and keeps an open pair separate", () => {
    const day = runDay([
      ["08:30:00", "in"], ["08:31:00", "in"], ["09:30:00", "out"], ["09:31:00", "out"],
      ["10:00:00", "in"], ["11:00:00", "out"], ["14:48:00", "in"]
    ], { policy: { ...policy, punchPairing: "pairs" } });
    expect(day.result).toMatchObject({ workedMinutes: 120, earlyMinutes: 0, checkOut: null, status: "pending" });
  });

  it("retains a completed machine pair before a directed re-entry", () => {
    const day = runDay([["08:30:00"], ["11:30:00"], ["14:10:00", "in"]]);
    expect(day.result).toMatchObject({ workedMinutes: 180, earlyMinutes: 0, checkOut: null, status: "pending" });
  });

  it("honours HR corrections and scheduled automatic attendance", () => {
    const manual = new Map([[date, { checkIn: time("08:30:00"), checkOut: time("14:48:00") }]]);
    expect(runDay([["14:48:00", "in"]], { manual }).result?.checkOut).toEqual(time("14:48:00"));
    const day = runDay([["08:30:00", "out"], ["18:00:00", "in"]], {
      automaticAttendanceDates: new Set([date]), now: +time("18:01:00")
    });
    expect(day.result).toMatchObject({ checkIn: time("08:30:00"), checkOut: time("18:00:00"), workedMinutes: 480 });
  });

  it("keeps a directed In after midnight on the night shift", () => {
    const arrival = vn("2027-01-01", "04:15");
    const [day] = run({
      from: date, to: date, now: +vn("2027-01-01", "05:50"),
      assignments: new Map([[date, "night"]]), punches: [arrival], punchDirections: new Map([[+arrival, "in"]])
    });
    expect(day.result).toMatchObject({ checkIn: arrival, checkOut: null, status: "pending" });
  });

  it("resolves a labelled punch within its segment instead of guessing the nearer boundary", () => {
    const segmented = { shifts: new Map([["hc", { ...office, midShiftPunchRequired: true }]]) };
    const day = runDay([["16:30:00", "in"]], { ...segmented, now: +time("16:40:00") });
    expect(day.result).toMatchObject({ checkIn: time("16:30:00"), checkOut: null, status: "pending" });
    expect(day.result?.flags).not.toContain("needs_explanation");
    const exit = runDay([["08:40:00", "out"]], segmented);
    expect(exit.result).toMatchObject({ checkIn: null, checkOut: time("08:40:00"), status: "missing_checkin" });
  });

  it("assigns a shared directed endpoint to just one of two adjoining shifts", () => {
    const options: Partial<EmployeeDaysInput> = {
      planned: new Map([[date, { shiftIds: ["am", "pm"], title: "QA", planId: "qa", kind: "shifts", autoAttendance: false }]]),
      shifts: new Map([["am", shift("am", 480, 720)], ["pm", shift("pm", 720, 1020)]])
    };
    const noon = time("12:00:00").toISOString();
    expect(runDay([["12:00:00", "in"]], options).shiftParts)
      .toMatchObject([{ checkIn: null, checkOut: null }, { checkIn: noon, checkOut: null }]);
    expect(runDay([["12:00:00", "out"]], options).shiftParts)
      .toMatchObject([{ checkIn: null, checkOut: noon }, { checkIn: null, checkOut: null }]);
  });

  it("does not relabel a directed exit on a day off", () => {
    const day = runDay([["10:12:00", "out"]], { assignments: new Map([[date, null]]) });
    expect(day.result).toMatchObject({ checkIn: null, checkOut: time("10:12:00"), status: "day_off" });
  });

  it("keeps a directed arrival open despite the fallback used for missing punches after the shift", () => {
    for (const missingPunchMode of ["half", "scheduled"] as const) {
      const options = { policy: { ...policy, missingPunchMode } };
      const logs: [string, "in"][] = [["14:48:16", "in"]];
      expect(runDay(logs, options).result).toMatchObject({
        status: "pending", checkIn: time("14:48:16"), checkOut: null, workUnits: 0
      });
      const closed = runDay(logs, { ...options, now: +time("18:01:00") }).result!;
      if (missingPunchMode === "scheduled") expect(closed.checkOut).toEqual(time("18:00:00"));
      else expect(closed.workUnits).toBe(0.5);
    }
  });
});
