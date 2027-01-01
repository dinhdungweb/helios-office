import type {Shift} from "@prisma/client";
import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {templateCalendarValues,templateSourceDay,templateMonthValues} from "./attendance-template-sources";
const shift={id:"s",code:"HC",name:"Hành chính",type:"fixed",startMinute:480,endMinute:1020,breakStartMinute:720,breakEndMinute:780,workUnits:1,segments:null,midShiftPunchRequired:false} as unknown as Shift;
const base={shiftId:"s",workedMinutes:480,workUnits:1,paidLeaveUnits:0,lateMinutes:0,earlyMinutes:0,status:"on_time",overtimeMinutes:0,flags:[],policySnapshot:null,nightMinutes:0,checkIn:new Date("2026-12-01T01:00:00Z"),checkOut:new Date("2026-12-01T10:00:00Z")};
const calendar=templateCalendarValues("2026-12-01",undefined,[1,2,3,4,5]);
it("AT-22 counts a completely unpunched absence in LEAVE until a direction is approved", () => {
  const missing = { ...base, status: "absent", checkIn: null, checkOut: null, workUnits: 0, workedMinutes: 0 };
  const shifts = new Map([["s", shift]]);
  const leave = { code: "annual", name: "Phép năm", paid: true, symbol: "P", units: 0.5 };
  const values = (day: Parameters<typeof templateSourceDay>[0], leaves: typeof leave[] = []) =>
    templateSourceDay(day, "2026-12-01", shifts, leaves, calendar, "Asia/Ho_Chi_Minh")
      .policySnapshot.shiftParts[0].templateValues;
  expect(values(missing)).toMatchObject({ LEAVE: 1, LEAVE_NOREASON: 1, LEAVE_P: 0, LEAVE_NOWORKDAY: 0 });
  expect(values({ ...missing, status: "missing_checkout", checkIn: base.checkIn }).LEAVE).toBe(0);
  expect(values({ ...missing, status: "missing_checkin", checkOut: base.checkOut }).LEAVE).toBe(0);
  expect(values({ ...missing, status: "pending" }).LEAVE).toBe(0);
  expect(values(missing, [leave])).toMatchObject({ LEAVE: 0.5, LEAVE_P: 0.5 });
  expect(values(missing, [{ ...leave, paid: false, code: "unpaid" }])).toMatchObject({ LEAVE: 0.5, LEAVE_NOWORKDAY: 0.5 });
});
it("AT-22 Trial 333 keeps missed punches distinct from approved unpaid windows", () => {
  const night = { ...shift, code: "CA_C", startMinute: 1320, endMinute: 360, breakStartMinute: null, breakEndMinute: null };
  const missing = { ...base, status: "absent", checkIn: null, checkOut: null, workUnits: 0, workedMinutes: 0 };
  for (const scheduled of [shift, night]) {
    for (const minutes of [undefined, 0, 60, 150]) {
      const part = { ...missing, unpaidAbsenceMinutes: minutes };
      const source = templateSourceDay({ ...missing, policySnapshot: { shiftParts: [part] } }, "2026-12-21",
        new Map([["s", scheduled]]), [], templateCalendarValues("2026-12-21", undefined, [1]), "Asia/Ho_Chi_Minh");
      expect(source.policySnapshot.shiftParts[0].templateValues).toMatchObject({
        OFF_TIME: (minutes ?? 0) / 60, TOTAL_HOUR: 8, LEAVE: 1, LEAVE_NOREASON: 1, NO_CHECKIN: 1, NO_CHECKOUT: 1,
      });
    }
  }
});
it("AT-38/39 Trial 553 exports 150 unpaid minutes independently of 250 worked", () => {
  const part = {...base, workedMinutes:250, workUnits:0.5208, unpaidAbsenceMinutes:150};
  const data = templateSourceDay({...part, policySnapshot:{shiftParts:[part]}}, "2026-12-10",
    new Map([["s", shift]]), [], calendar, "Asia/Ho_Chi_Minh");
  expect(data.policySnapshot.shiftParts[0].templateValues.OFF_TIME).toBe(2.5);
});
describe("AT-27 MONTH YEAR_JOIN parity with controlled Trial periods",()=>{
 const employee={id:"qa",code:"QA",fullName:"QA",department:{id:"d",name:"QA"},position:null,jobTitle:null,startDate:new Date("2026-01-01"),endDate:null};
 it("uses completed months at the period end for current and future periods",()=>{
  expect(templateMonthValues(employee,"2026-12-01","2026-12-31").YEAR_JOIN).toBe(0.9);
  expect(templateMonthValues(employee,"2027-06-01","2027-06-30").YEAR_JOIN).toBe(1.4);
  expect(templateMonthValues(employee,"2027-01-01","2027-01-31").YEAR_JOIN).toBe(1);
  expect(templateMonthValues({...employee,startDate:new Date("2026-12-20")},"2026-12-01","2026-12-31").YEAR_JOIN).toBe(0);
 });
 it("exposes the same source value to expressions without a second rounding or browser clock",()=>{
  const row={scope:"MONTH" as const,key:"QA_TENURE",kind:"constant" as const,label:"QA",expression:"=YEAR_JOIN*100",result:"number" as const,company:true,personal:true,description:""};
  const month=templateMonthValues(employee,"2027-06-01","2027-06-30");
  const result=evaluateTemplateFormulas(compileTemplateFormulas([row]),[],[],undefined,month);
  expect(result.month.QA_TENURE).toBe(140);expect(result.issues).toEqual([]);
 });
});
describe("AT-27 actual calculation source values",()=>{
 it("keeps carried mission credit on a day without a shift out of holiday/bonus totals",()=>{
  const source=templateSourceDay({...base,shiftId:null,workedMinutes:360,workUnits:0.75,policySnapshot:{templateSourceVersion:1,shiftParts:[],missionCredits:[{requestId:"r",bookedMinutes:360,minutes:360,nightMinutes:360,units:0.75}]}},"2026-12-01",new Map([["s",shift]]),[],calendar,"Asia/Ho_Chi_Minh");
  const result=evaluateTemplateFormulas(compileTemplateFormulas([]),[{date:"2026-12-01",source}],["2026-12-01"]);
  expect(result.month).toMatchObject({CAL_WORKDAY:0.75,CAL_WORKHOUR:6,CAL_WORKDAY_MISSION:0.75,CAL_WORKHOUR_MISSION:6,CAL_WORKDAY_HOLIDAY:0,CAL_WORKHOUR_HOLIDAY:0});
  expect(result.issues).toEqual([]);
 });
 it("partitions mission credit from shifts while preserving the calculated day and month total",()=>{
  const credits=[{requestId:"r",bookedMinutes:480,minutes:450,nightMinutes:0,units:0.94}];
  const source=templateSourceDay({...base,workedMinutes:450,workUnits:0.94,flags:["business_trip"],policySnapshot:{templateSourceVersion:1,shiftParts:[{...base,workedMinutes:450,workUnits:0.94,missionCredits:credits}]}},"2026-12-01",new Map([["s",shift]]),[],calendar,"Asia/Ho_Chi_Minh");
  expect(source.policySnapshot.shiftParts[0]).toMatchObject({workedMinutes:0,workUnits:0});
  expect(source.templateValues).toMatchObject({CAL_WORKMINUTE_MISSION:450,CAL_WORKHOUR_MISSION:7.5,CAL_WORKDAY_MISSION:0.94});
  const result=evaluateTemplateFormulas(compileTemplateFormulas([]),[{date:"2026-12-01",source}],["2026-12-01"]);
  expect(result.month).toMatchObject({CAL_WORKHOUR_SHIFT:0,CAL_WORKHOUR_MISSION:7.5,CAL_WORKHOUR:7.5,CAL_WORKDAY:0.94});
  expect(result.issues).toEqual([]);
 });
 it("keeps legacy trip attribution unavailable and subtracts actual night credits from shift daylight",()=>{
  const old=templateSourceDay({...base,flags:["business_trip"]},"2026-12-01",new Map([["s",shift]]),[],calendar,"Asia/Ho_Chi_Minh");
  expect(old.templateValues.CAL_WORKHOUR_MISSION).toBeNull();
  const source=templateSourceDay({...base,nightMinutes:240,flags:["business_trip"],policySnapshot:{shiftParts:[{...base,nightMinutes:240,missionCredits:[{requestId:"r",bookedMinutes:240,minutes:240,nightMinutes:240,units:0.5}]}]}},"2026-12-01",new Map([["s",shift]]),[],calendar,"Asia/Ho_Chi_Minh");
  expect(source.policySnapshot.shiftParts[0].templateValues).toMatchObject({WORKHOUR_NIGHT:0,WORKHOUR_LIGHT:4});
 });
 it("uses company-local timestamps and restores per-shift metadata from JSON snapshots",()=>{
  const source=templateSourceDay({...base,policySnapshot:{shiftParts:[{...base,checkIn:base.checkIn.toISOString(),checkOut:base.checkOut.toISOString(),nightMinutes:90}]}} ,"2026-12-01",new Map([["s",shift]]),[],calendar,"Asia/Ho_Chi_Minh");
  const values=source.policySnapshot.shiftParts[0].templateValues;
  expect(values).toMatchObject({CODE:"HC",CHECKIN:"2026-12-01 08:00:00",CHECKOUT:"2026-12-01 17:00:00",TIMECHECKIN:"08:00:00",WORKHOUR_NIGHT:1.5,WORKHOUR_LIGHT:6.5,TOTAL_HOUR:8});
  expect(source.templateValues.CHECKIN).toBe("2026-12-01 08:00:00");
 });
 it("keeps paid holidays separate from annual leave and generates actual configured leave codes",()=>{
  const leave=[{code:"annual",name:"Phép năm",symbol:"P",paid:true,units:0.5}];
  const source=templateSourceDay({...base,paidLeaveUnits:1},"2026-12-01",new Map([["s",shift]]),leave,calendar,"Asia/Ho_Chi_Minh",[{code:"annual",symbol:"P"},{code:"child_sick",symbol:"CÔ"},{code:"unpaid"}]);
  expect(source.templateValues).toMatchObject({LEAVE_P:0.5,LEAVE_WORKDAY:0.5,LEAVE_WORKHOUR:4,LEAVE_TYPE_P:0.5,LEAVE_TYPE_ANNUAL:0.5,LEAVE_TYPE_CO:0,LEAVE_TYPE_CHILD_SICK:0,LEAVE_TYPE_UNPAID:0});
  const row={scope:"MONTH" as const,key:"PER_TYPE",kind:"column" as const,label:"Phép",expression:"LEAVE_TYPE_ANNUAL",result:"number" as const,company:true,personal:true,description:""};
  const report=evaluateTemplateFormulas(compileTemplateFormulas([row]),[{date:"2026-12-01",source}], ["2026-12-01"]);
  expect(report.month.PER_TYPE).toBe(0.5);
 });
 it("retains overtime day/night buckets and converts units using the actual shift",()=>{
  const source=templateSourceDay({...base,overtimeMinutes:120,otNormalDayMinutes:60,otNormalNightMinutes:60},"2026-12-01",new Map([["s",shift]]),[],calendar,"Asia/Ho_Chi_Minh");
  expect(source.overtimeParts).toEqual([expect.objectContaining({WORKHOUR:1,WORKDAY:0.125,NIGHT:0}),expect.objectContaining({WORKHOUR:1,WORKDAY:0.125,NIGHT:1})]);
  const result=evaluateTemplateFormulas(compileTemplateFormulas([]),[{date:"2026-12-01",source}],["2026-12-01"]);
  expect(result.month).toMatchObject({CAL_WORKHOUR:10,CAL_WORKHOUR_OVERTIME:2,CAL_WORKDAY:1.25});
  expect(result.issues).toEqual([]);
 });
 it("does not guess night minutes for old ambiguous data or turn a make-up workday into a rest day",()=>{
  const source=templateSourceDay({...base,policySnapshot:{shiftParts:[{...base,nightMinutes:undefined},{...base,nightMinutes:undefined}]}},"2026-12-01",new Map([["s",shift]]),[],calendar,"Asia/Ho_Chi_Minh");
  expect(source.policySnapshot.shiftParts[0].templateValues.WORKHOUR_NIGHT).toBeNull();
  expect(templateCalendarValues("2026-12-05",{type:"compensatory_workday",paid:true},[1,2,3,4,5])).toMatchObject({LEAVEDAY:0,HOLIDAY:0,DAY_OFF:0});
  expect(templateCalendarValues("2026-12-06",undefined,[1,2,3,4,5])).toMatchObject({WEEKDAY:8,LEAVEDAY:1});
 });
});

describe("observed Trial calculation aliases",()=>{
 it("calculates night/day overtime and total aliases from the actual day/night buckets",()=>{
  const source=templateSourceDay({...base,overtimeMinutes:120,otNormalDayMinutes:60,otNormalNightMinutes:60},"2026-12-01",new Map([["s",shift]]),[],calendar,"Asia/Ho_Chi_Minh");
  const formula=(key:string,expression:string)=>({scope:"MONTH" as const,kind:"column" as const,key,label:key,expression,result:"number" as const,personal:true,company:true,description:""});
  const result=evaluateTemplateFormulas(compileTemplateFormulas([formula("NIGHT_OT","CAL_WORKHOUR_OVERTIME_NIGHT"),formula("ACTUAL_NIGHT_OT","WORKHOUR_OVERTIME_NIGHT"),formula("NORMAL_OT","CAL_HOUR_OVERTIME_SHIFTDAY"),formula("ALL_CALCULATED","TOTAL_CAL_WORKHOUR"),formula("BY_SHIFT","WORKHOUR_SHIFT")]),[{date:"2026-12-01",source}],["2026-12-01"]);
  expect(result.month).toMatchObject({NIGHT_OT:1,ACTUAL_NIGHT_OT:1,NORMAL_OT:2,ALL_CALCULATED:10,BY_SHIFT:8});expect(result.issues).toEqual([]);
 });
 it("retains real leave symbols, assignment metadata and contract values for each shift date",()=>{
  const source=templateSourceDay(base,"2026-12-01",new Map([["s",shift]]),[{code:"annual",name:"Phép",symbol:"P",paid:true,units:0.5}],{...calendar,ASSIGN_ID:"assignment",NOTES:"Ca đã xếp",CONTRACT_TYPE_ID:"ct",CONTRACT_TYPE:"Có thời hạn"},"Asia/Ho_Chi_Minh");
  expect(source.policySnapshot.shiftParts[0].templateValues).toMatchObject({LEAVE_SIGN:"P",ASSIGN_ID:"assignment",NOTES:"Ca đã xếp",CONTRACT_TYPE_ID:"ct",CONTRACT_TYPE:"Có thời hạn"});
 });
});

describe("AT-27 paid night leave",()=>{
  it("intersects the approved time with the night schedule and excludes the break",()=>{
    const night={...shift,startMinute:1320,endMinute:360,breakStartMinute:60,breakEndMinute:90};
    const day={...base,workedMinutes:0,workUnits:0,paidLeaveUnits:0.5,
      scheduledStart:new Date("2026-12-01T15:00:00Z"),scheduledEnd:new Date("2026-12-01T23:00:00Z")};
    const leave={code:"annual",name:"Phép",symbol:"P",paid:true,units:0.5,
      windows:[{start:"2026-12-01T15:00:00Z",end:"2026-12-01T19:00:00Z"}]};
    const value=(paid:boolean)=>templateSourceDay(day,"2026-12-01",new Map([["s",night]]),[{...leave,paid}],calendar,
      "Asia/Ho_Chi_Minh").policySnapshot.shiftParts[0].templateValues.LEAVE_WORKHOUR_NIGHT;
    expect(value(true)).toBe(3.5);
    expect(value(false)).toBe(0);
  });
});

describe("AT-37 corrected attendance in a template with its own meal formula", () => {
  const date = "2026-12-10";
  const formulas = compileTemplateFormulas([{
    scope: "SHIFTS", kind: "formula", key: "CAL_MEALDAY", label: "Công ăn",
    expression: "=IF(WORKHOUR>=6,1,0)", result: "number", personal: true, company: true, description: "",
  }]);
  const first = { ...base, workedMinutes: 120, workUnits: 0.25, lateMinutes: 10, status: "late" };
  const second = { ...base, workedMinutes: 360, workUnits: 0.75 };
  const evaluate = (workedMinutes: number, split: boolean) => {
    const day = {
      ...base, workedMinutes, lateMinutes: split ? 10 : 0, status: split ? "late" : "on_time",
      flags: split ? ["manual", "multiple_shifts"] : ["manual"], overtimeMinutes: 30,
      policySnapshot: { shiftParts: split ? [first, second] : [base] },
    };
    const source = templateSourceDay(day, date, new Map([["s", shift]]), [], calendar, "Asia/Ho_Chi_Minh");
    return evaluateTemplateFormulas(formulas, [{ date, source }], [date]);
  };
  it("uses the corrected single shift before building formula inputs", () => {
    expect(evaluate(240, false).days[0].meal?.shift).toBe(0);
  });
  it("accepts different shift statuses when the day still matches the combined shifts", () => {
    const result = evaluate(480, true);
    expect(result.issues).toEqual([]);
    expect(result.days[0].meal?.shift).toBe(1);
  });
  it("does not reuse a stale breakdown after a daily edit", () => {
    expect(evaluate(470, true).issues).toContainEqual(expect.stringContaining("từng ca"));
  });
});
