import type {Shift} from "@prisma/client";
import {calculateEmployeeDays,type CalcPolicy,type CalcShift} from "./engine/employee-days";
import {templateCalendarValues,templateSourceDay} from "./attendance-template-sources";
import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {templateWorkedCalendarHours} from "./attendance-template-work-hours";

const date="2026-12-01",timezone="Asia/Ho_Chi_Minh";
const at=(day:string,time:string)=>new Date(`${day}T${time}:00+07:00`);
const policy={timezone,workWeekdays:[1,2,3,4,5,6,7],defaultShiftId:null,lateGraceMinutes:0,earlyGraceMinutes:0,lateCountMode:"full",missingPunchMode:"pending",punchWindowBeforeMinutes:120,punchWindowAfterMinutes:120,roundingMinutes:0,punchPairing:"first_last",overnightAttribution:"shift_start",workUnitMode:"actual",workUnitRoundingHundredths:1,outsideShiftMode:"record",holidayPaid:true,lateEarlyUnit:"minute",overnightSplit:"none",continuousShiftMaxDays:0,shiftGapExemptMinutes:0,outsidePunchGaps:false,unpaidLeaveCancelsHoliday:false} as CalcPolicy;
const shift={id:"night",code:"NIGHT",name:"QA night",type:"fixed",startMinute:1200,endMinute:480,breakStartMinute:60,breakEndMinute:180,requiredMinutes:null,workUnits:1,lateGraceMinutes:null,earlyGraceMinutes:null,lateCountMode:null,missingPunchMode:null,punchWindowBeforeMinutes:null,punchWindowAfterMinutes:null,autoDetect:false,applyDepartmentIds:[],applyPositionIds:[]} as unknown as CalcShift & Shift;
const shifts=new Map([[shift.id,shift]]);
const formula=(key:string,expression:string)=>({scope:"MONTH" as const,key,expression,kind:"column" as const,label:key,result:"number" as const,company:true,personal:true,description:""});

describe("AT-27 physical calendar hours",()=>{
 it("separates a cross-midnight shift into today/next day and night/daylight after its break",()=>{
  const [day]=calculateEmployeeDays({from:date,to:date,policy,shifts,holidays:new Map(),assignments:new Map([[date,shift.id]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"20:00"),at("2026-12-02","08:00")],manual:new Map()});
  expect(day.result).toMatchObject({workedMinutes:600,nightMinutes:360,workUnits:1});
  const source=templateSourceDay({...day.result!,flags:day.result!.flags,policySnapshot:{shiftParts:JSON.parse(JSON.stringify(day.shiftParts))}},date,shifts,[],templateCalendarValues(date,undefined,policy.workWeekdays),timezone);
  expect(source.policySnapshot.shiftParts[0].templateValues).toMatchObject({WORKHOUR_TODAY_NIGHT:0,WORKHOUR_TODAY_LIGHT:0,WORKHOUR_NEXTDAY_NIGHT:0,WORKHOUR_NEXTDAY_LIGHT:0,WORKHOUR_OVER_NIGHT:0,WORKHOUR_OVER_LIGHT:0});
  expect(source.policySnapshot.shiftParts[0].templateValues.WORKHOUR_DAY).toBeCloseTo(4-1/3600,10);
  const report=evaluateTemplateFormulas(compileTemplateFormulas([formula("TODAY","SUM(SHIFTS!WORKHOUR_DAY)"),formula("NEXT","SUM(SHIFTS!WORKHOUR_NEXTDAY_NIGHT)+SUM(SHIFTS!WORKHOUR_NEXTDAY_LIGHT)"),formula("DAILY","SUM(DATES!WORKHOUR_DAY)")]),[{date,source}],[date]);
  expect(report.month.TODAY).toBeCloseTo(4-1/3600,6);expect(report.month.DAILY).toBeCloseTo(4-1/3600,6);expect(report.month.NEXT).toBe(0);expect(report.issues).toEqual([]);
 });
 it("preserves the gaps in paired punches rather than filling between first and last",()=>{
  const [day]=calculateEmployeeDays({from:date,to:date,policy:{...policy,punchPairing:"pairs"},shifts,holidays:new Map(),assignments:new Map([[date,shift.id]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"20:00"),at("2026-12-02","00:00"),at("2026-12-02","04:00"),at("2026-12-02","08:00")],manual:new Map()});
  expect(day.result).toMatchObject({workedMinutes:480,nightMinutes:240});
  const hours=templateWorkedCalendarHours(day.shiftParts![0].templateWorkSpans,date,timezone,"split_full");
  expect(hours).toMatchObject({WORKHOUR_TODAY_NIGHT:2,WORKHOUR_TODAY_LIGHT:2,WORKHOUR_NEXTDAY_NIGHT:2,WORKHOUR_NEXTDAY_LIGHT:2});expect(hours.WORKHOUR_DAY).toBeCloseTo(8-1/3600,10);
 });
 it("excludes attributed business trips from the shift hours without deducting them twice from attendance",()=>{
  const [day]=calculateEmployeeDays({from:date,to:date,policy,shifts,holidays:new Map(),assignments:new Map([[date,shift.id]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"20:00"),at("2026-12-02","08:00")],manual:new Map(),businessTrips:new Map([[date,[{start:at(date,"20:00"),end:at(date,"22:00"),sourceRequestId:"qa-trip"}]]])});
  expect(day.result).toMatchObject({workedMinutes:600,missionCredits:[expect.objectContaining({minutes:120})]});
  const hours=templateWorkedCalendarHours(day.shiftParts![0].templateWorkSpans,date,timezone,"split_full");expect(hours).toMatchObject({WORKHOUR_TODAY_NIGHT:2,WORKHOUR_TODAY_LIGHT:0,WORKHOUR_NEXTDAY_NIGHT:4,WORKHOUR_NEXTDAY_LIGHT:2});expect(hours.WORKHOUR_DAY).toBeCloseTo(8-1/3600,10);
 });
 it("retains physical intervals when the policy allocates a proportion of the shift to the next attendance day",()=>{
  const [day]=calculateEmployeeDays({from:date,to:"2026-12-02",policy:{...policy,overnightSplit:"split"},shifts,holidays:new Map(),assignments:new Map([[date,shift.id],["2026-12-02",null]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"20:00"),at("2026-12-02","08:00")],manual:new Map()});
  expect(day.result!.workedMinutes).toBe(200);
  expect(templateWorkedCalendarHours(day.shiftParts![0].templateWorkSpans,date,timezone,"split").WORKHOUR_DAY).toBeCloseTo(4-1/3600,10);
 });
 it("leaves HR totals without matching intervals unavailable instead of inventing an allocation",()=>{
  const [day]=calculateEmployeeDays({from:date,to:date,policy,shifts,holidays:new Map(),assignments:new Map([[date,shift.id]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"20:00"),at("2026-12-02","08:00")],manual:new Map([[date,{workedMinutes:500}]])});
  expect(day.result!.workedMinutes).toBe(500);expect(day.shiftParts![0].templateWorkSpans).toBeNull();
  const source=templateSourceDay({...day.result!,policySnapshot:{shiftParts:day.shiftParts}},date,shifts,[],templateCalendarValues(date,undefined,policy.workWeekdays),timezone);
  const report=evaluateTemplateFormulas(compileTemplateFormulas([formula("PHYSICAL","SUM(SHIFTS!WORKHOUR_DAY)")]),[{date,source}],[date]);
  expect(report.month.PHYSICAL).toBeNull();expect(report.issues.join(" ")).toContain("WORKHOUR_DAY");
 });
 it("does not derive old snapshots from today's shift definition or sparse punch clocks",()=>{
  const source=templateSourceDay({shiftId:shift.id,workedMinutes:600,workUnits:1,paidLeaveUnits:0,lateMinutes:0,earlyMinutes:0,status:"on_time",flags:[],overtimeMinutes:0,policySnapshot:null,checkIn:at(date,"20:00"),checkOut:at("2026-12-02","08:00")},date,shifts,[],templateCalendarValues(date,undefined,policy.workWeekdays),timezone);
  expect(source.policySnapshot.shiftParts[0].templateValues.WORKHOUR_DAY).toBeNull();
 });
 it("uses timezone boundaries across the repeated DST hour",()=>{
  expect(templateWorkedCalendarHours([{start:"2026-11-01T04:00:00.000Z",end:"2026-11-01T09:00:00.000Z"}],"2026-11-01","America/New_York","split_full")).toEqual({WORKHOUR_DAY:5,WORKHOUR_TODAY_NIGHT:5,WORKHOUR_TODAY_LIGHT:0,WORKHOUR_NEXTDAY_NIGHT:0,WORKHOUR_NEXTDAY_LIGHT:0,WORKHOUR_OVER_NIGHT:0,WORKHOUR_OVER_LIGHT:0});
 });
 it.each([undefined,null,[{start:"bad",end:"also bad"}],[{start:"2026-12-01T13:00:00Z",end:"2026-12-01T12:00:00Z"}],[{start:"2026-12-01T13:00:00Z",end:"2026-12-01T15:00:00Z"},{start:"2026-12-01T14:00:00Z",end:"2026-12-01T16:00:00Z"}]])("rejects missing or inconsistent interval provenance %#",value=>{
  expect(templateWorkedCalendarHours(value,date,timezone,"none").WORKHOUR_DAY).toBeNull();
 });
 it("distinguishes an observed zero from missing provenance",()=>{
  expect(templateWorkedCalendarHours([],date,timezone,"none")).toEqual({WORKHOUR_DAY:0,WORKHOUR_TODAY_NIGHT:0,WORKHOUR_TODAY_LIGHT:0,WORKHOUR_NEXTDAY_NIGHT:0,WORKHOUR_NEXTDAY_LIGHT:0,WORKHOUR_OVER_NIGHT:0,WORKHOUR_OVER_LIGHT:0});
 });
 it.each(["none","split","split_full"] as const)("matches controlled Trial 552 in %s mode, without turning carried shift time into holiday pay",mode=>{
  const night={...shift,startMinute:1320,endMinute:360,breakStartMinute:null,breakEndMinute:null},catalog=new Map([[night.id,night]]);
  const days=calculateEmployeeDays({from:date,to:"2026-12-02",policy:{...policy,overnightSplit:mode},shifts:catalog,holidays:new Map(),assignments:new Map([[date,night.id],["2026-12-02",null]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"22:00"),at("2026-12-02","06:00")],manual:new Map()});
  const cells=days.map(day=>({date:day.workDate,source:templateSourceDay({...day.result!,policySnapshot:{shiftParts:JSON.parse(JSON.stringify(day.shiftParts)),templateShiftCarry:day.result!.templateShiftCarry}},day.workDate,catalog,[],templateCalendarValues(day.workDate,undefined,policy.workWeekdays),timezone)}));
  const report=evaluateTemplateFormulas(compileTemplateFormulas([formula("SHIFT_HOURS","SUM(SHIFTS!WORKHOUR)"),formula("DAY_HOURS","SUM(SHIFTS!WORKHOUR_DAY)"),formula("TODAY_NIGHT","SUM(SHIFTS!WORKHOUR_TODAY_NIGHT)"),formula("NEXT_NIGHT","SUM(SHIFTS!WORKHOUR_NEXTDAY_NIGHT)")]),cells,cells.map(cell=>cell.date));
  const total=mode==="split"?2:8;
  expect(report.month).toMatchObject({SHIFT_HOURS:total,CAL_WORKHOUR:total,CAL_WORKDAY_HOLIDAY:0,CAL_WORKHOUR_HOLIDAY:0,TODAY_NIGHT:mode==="split_full"?2:0,NEXT_NIGHT:mode==="split_full"?6:0});
  expect(report.month.DAY_HOURS).toBeCloseTo((mode==="split_full"?8:2)-1/3600,6);expect(report.issues).toEqual([]);
 });
 it("does not infer the historical mode from today's policy",()=>{
  expect(templateWorkedCalendarHours([],date,timezone,undefined).WORKHOUR_DAY).toBeNull();
  expect(templateWorkedCalendarHours([],date,timezone,["none"]).WORKHOUR_DAY).toBeNull();
 });
 it.each(["split","split_full"] as const)("does not attach carried night work to the next day's own unworked shift in %s mode",mode=>{
  const night={...shift,startMinute:1320,endMinute:360,breakStartMinute:null,breakEndMinute:null},morning={...shift,id:"morning",startMinute:480,endMinute:1020,breakStartMinute:720,breakEndMinute:780},catalog=new Map<string,CalcShift & Shift>([[night.id,night],[morning.id,morning]]);
  const days=calculateEmployeeDays({from:date,to:"2026-12-02",policy:{...policy,overnightSplit:mode},shifts:catalog,holidays:new Map(),assignments:new Map([[date,night.id],["2026-12-02",morning.id]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"22:00"),at("2026-12-02","06:00")],manual:new Map()});
  const cells=days.map(day=>({date:day.workDate,source:templateSourceDay({...day.result!,policySnapshot:{shiftParts:JSON.parse(JSON.stringify(day.shiftParts)),templateShiftCarry:day.result!.templateShiftCarry}},day.workDate,catalog,[],templateCalendarValues(day.workDate,undefined,policy.workWeekdays),timezone)}));
  const report=evaluateTemplateFormulas(compileTemplateFormulas([formula("TOTAL","SUM(SHIFTS!WORKHOUR)")]),cells,cells.map(cell=>cell.date));
  expect(report.month.TOTAL).toBe(mode==="split"?2:8);expect(report.month.CAL_WORKHOUR).toBe(mode==="split"?2:8);expect(report.issues).toEqual([]);
  expect(cells[1].source.policySnapshot.shiftParts[0].workedMinutes).toBe(0);
 });
 it.each(["split","split_full"] as const)("does not split an incoming carry again across consecutive night shifts in %s mode",mode=>{
  const night={...shift,startMinute:1320,endMinute:360,breakStartMinute:null,breakEndMinute:null},catalog=new Map([[night.id,night]]);
  const days=calculateEmployeeDays({from:date,to:"2026-12-03",policy:{...policy,overnightSplit:mode},shifts:catalog,holidays:new Map(),assignments:new Map([[date,night.id],["2026-12-02",night.id],["2026-12-03",null]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"22:00"),at("2026-12-02","06:00"),at("2026-12-02","22:00"),at("2026-12-03","06:00")],manual:new Map()});
  expect(days.map(day=>day.result?.workedMinutes)).toEqual([120,480,360]);
  const cells=days.map(day=>({date:day.workDate,source:templateSourceDay({...day.result!,policySnapshot:{shiftParts:JSON.parse(JSON.stringify(day.shiftParts)),templateShiftCarry:day.result!.templateShiftCarry}},day.workDate,catalog,[],templateCalendarValues(day.workDate,undefined,policy.workWeekdays),timezone)}));
  const report=evaluateTemplateFormulas(compileTemplateFormulas([formula("TOTAL","SUM(SHIFTS!WORKHOUR)")]),cells,cells.map(cell=>cell.date));
  expect(report.month.TOTAL).toBe(mode==="split"?4:16);expect(report.month.CAL_WORKHOUR).toBe(mode==="split"?4:16);expect(report.issues).toEqual([]);
 });
 it.each(["none","split","split_full"] as const)("places OVER on the originating SHIFTS date and receiving DATES date in %s mode",mode=>{
  const night={...shift,startMinute:1320,endMinute:360,breakStartMinute:null,breakEndMinute:null},catalog=new Map([[night.id,night]]);
  const days=calculateEmployeeDays({from:date,to:"2026-12-02",policy:{...policy,overnightSplit:mode},shifts:catalog,holidays:new Map(),assignments:new Map([[date,night.id],["2026-12-02",null]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"22:00"),at("2026-12-02","06:00")],manual:new Map()});
  const cells=days.map(day=>({date:day.workDate,source:templateSourceDay({...day.result!,policySnapshot:{shiftParts:JSON.parse(JSON.stringify(day.shiftParts)),templateOverHours:day.result!.templateOverHours,templateShiftCarry:day.result!.templateShiftCarry}},day.workDate,catalog,[],templateCalendarValues(day.workDate,undefined,policy.workWeekdays),timezone)}));
  const hours=mode==="none"?0:6;
  expect(cells[0].source.policySnapshot.shiftParts[0].templateValues.WORKHOUR_OVER_NIGHT).toBe(hours);
  expect(cells.map(cell=>cell.source.templateValues.WORKHOUR_OVER_NIGHT)).toEqual([0,hours]);
  const result=evaluateTemplateFormulas(compileTemplateFormulas([formula("SHIFT_OVER","SUM(SHIFTS!WORKHOUR_OVER_NIGHT)"),formula("DATE_OVER","SUM(DATES!WORKHOUR_OVER_NIGHT)")]),cells,cells.map(cell=>cell.date));
  expect(result.month.SHIFT_OVER).toBe(hours);expect(result.month.DATE_OVER).toBe(hours);expect(result.issues).toEqual([]);
 });
 it("keeps a previous calculation range's physical carry in a receiving date snapshot, including daylight after breaks",()=>{
  const days=calculateEmployeeDays({from:"2026-12-02",to:"2026-12-02",policy:{...policy,overnightSplit:"split_full"},shifts,holidays:new Map(),assignments:new Map([[date,shift.id],["2026-12-02",null]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"20:00"),at("2026-12-02","08:00")],manual:new Map()});
  expect(days).toHaveLength(1);expect(days[0].result!.templateOverHours).toEqual({night:4,light:2});
 });
 it("carries hours across a month boundary using the loaded previous-day context",()=>{
  const days=calculateEmployeeDays({from:"2026-12-01",to:"2026-12-01",policy:{...policy,overnightSplit:"split_full"},shifts,holidays:new Map(),assignments:new Map([["2026-11-30",shift.id],["2026-12-01",null]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at("2026-11-30","20:00"),at("2026-12-01","08:00")],manual:new Map()});
  expect(days[0].result!.templateOverHours).toEqual({night:4,light:2});
 });
 it("does not duplicate OVER across consecutive overnight shifts",()=>{
  const night={...shift,startMinute:1320,endMinute:360,breakStartMinute:null,breakEndMinute:null},catalog=new Map([[night.id,night]]);
  const days=calculateEmployeeDays({from:date,to:"2026-12-03",policy:{...policy,overnightSplit:"split_full"},shifts:catalog,holidays:new Map(),assignments:new Map([[date,night.id],["2026-12-02",night.id],["2026-12-03",null]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"22:00"),at("2026-12-02","06:00"),at("2026-12-02","22:00"),at("2026-12-03","06:00")],manual:new Map()});
  expect(days.map(day=>day.result!.templateOverHours)).toEqual([{night:0,light:0},{night:6,light:0},{night:6,light:0}]);
 });
 it("keeps OVER unavailable when the previous shift has no physical provenance",()=>{
  const days=calculateEmployeeDays({from:date,to:"2026-12-02",policy:{...policy,overnightSplit:"split"},shifts,holidays:new Map(),assignments:new Map([[date,shift.id],["2026-12-02",null]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"20:00"),at("2026-12-02","08:00")],manual:new Map([[date,{workedMinutes:500}]])});
  expect(days[1].result!.templateOverHours).toBeNull();
  const legacy=templateSourceDay({...days[1].result!,policySnapshot:{}},"2026-12-02",shifts,[],templateCalendarValues("2026-12-02",undefined,policy.workWeekdays),timezone);
  expect(legacy.templateValues.WORKHOUR_OVER_NIGHT).toBeNull();expect(legacy.templateValues.WORKHOUR_OVER_LIGHT).toBeNull();
 });
 it.each([
  {name:"Trial fixed leave window on its shift date",on:true,pairing:"first_last",times:[[date,"22:00"],["2026-12-02","06:00"]],hours:[7,0]},
  {name:"leave window shared at midnight",on:false,pairing:"first_last",times:[[date,"22:00"],["2026-12-02","06:00"]],hours:[1,6]},
  {name:"paired presence with an unpaid two-hour gap",on:true,pairing:"pairs",times:[[date,"22:00"],["2026-12-02","00:00"],["2026-12-02","02:00"],["2026-12-02","06:00"]],hours:[5,0]}
 ])("keeps compensatory hours out of paid overtime: $name",config=>{
  const nbShift={...shift,startMinute:1320,endMinute:1380,breakStartMinute:null,breakEndMinute:null,overtimeSegments:[{startMinute:1380,endMinute:360,nextDay:false,mode:"leave",workUnits:null}],overtimeOnShiftDate:config.on},catalog=new Map([[nbShift.id,nbShift]]);
  const days=calculateEmployeeDays({from:date,to:"2026-12-02",policy:{...policy,punchPairing:config.pairing as "pairs"|"first_last"},shifts:catalog,holidays:new Map(),assignments:new Map([[date,nbShift.id],["2026-12-02",null]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:config.times.map(([d,t])=>at(d,t)),manual:new Map()});
  expect(days.map(day=>(day.result!.compensatoryMinutes??0)/60)).toEqual(config.hours);
  const cells=days.map(day=>({date:day.workDate,source:templateSourceDay({...day.result!,policySnapshot:{shiftParts:JSON.parse(JSON.stringify(day.shiftParts)),compensatoryMinutes:day.result!.compensatoryMinutes??0,compensatorySpans:day.result!.compensatorySpans,overtimeSpans:day.result!.overtimeSpans}},day.workDate,catalog,[],templateCalendarValues(day.workDate,undefined,policy.workWeekdays),timezone)}));
  const result=evaluateTemplateFormulas(compileTemplateFormulas([formula("SHIFT_NB","SUM(SHIFTS!WORKHOUR_NB)"),formula("OT_NB","SUM(OVERTIMES!WORKHOUR_NB)"),formula("CAL_NB","SUM(OVERTIMES!CAL_WORKHOUR_NB)"),formula("PAID_OT","SUM(OVERTIMES!WORKHOUR)")]),cells,cells.map(cell=>cell.date));
  const total=config.hours.reduce((a,b)=>a+b,0);expect(result.month).toMatchObject({SHIFT_NB:0,OT_NB:total,CAL_NB:total,PAID_OT:0,CAL_WORKHOUR:1});expect(result.issues).toEqual([]);
 });
 it("keeps mixed paid and compensatory windows distinct",()=>{
  const nbShift={...shift,startMinute:1320,endMinute:1380,breakStartMinute:null,breakEndMinute:null,overtimeSegments:[{startMinute:1380,endMinute:60,nextDay:false,mode:"work",workUnits:null},{startMinute:60,endMinute:360,nextDay:true,mode:"leave",workUnits:null}],overtimeOnShiftDate:true},catalog=new Map([[nbShift.id,nbShift]]);
  const [day]=calculateEmployeeDays({from:date,to:date,policy,shifts:catalog,holidays:new Map(),assignments:new Map([[date,nbShift.id]]),departmentDefaultShiftId:null,employment:{startDate:null,endDate:null},punches:[at(date,"22:00"),at("2026-12-02","06:00")],manual:new Map()});
  const source=templateSourceDay({...day.result!,policySnapshot:{shiftParts:JSON.parse(JSON.stringify(day.shiftParts)),compensatoryMinutes:day.result!.compensatoryMinutes,compensatorySpans:day.result!.compensatorySpans,overtimeSpans:day.result!.overtimeSpans}},date,catalog,[],templateCalendarValues(date,undefined,policy.workWeekdays),timezone);
  const result=evaluateTemplateFormulas(compileTemplateFormulas([formula("NB","SUM(OVERTIMES!WORKHOUR_NB)"),formula("PAID","SUM(OVERTIMES!WORKHOUR)")]),[{date,source}],[date]);expect(result.month).toMatchObject({NB:5,PAID:2,CAL_WORKHOUR:3});expect(result.issues).toEqual([]);
  const legacy=templateSourceDay({...day.result!,policySnapshot:{shiftParts:JSON.parse(JSON.stringify(day.shiftParts)),overtimeSpans:day.result!.overtimeSpans}},date,catalog,[],templateCalendarValues(date,undefined,policy.workWeekdays),timezone);
  const unavailable=evaluateTemplateFormulas(compileTemplateFormulas([formula("NB","SUM(OVERTIMES!WORKHOUR_NB)")]),[{date,source:legacy}],[date]);expect(unavailable.month.NB).toBeNull();expect(unavailable.issues.join(" ")).toContain("WORKHOUR_NB");
 });
});

it("AT-27 passes actual seconds, automatic flags and net OT through the stored shift snapshot", () => {
  const dayShift = {...shift, startMinute:480, endMinute:1020, breakStartMinute:720, breakEndMinute:780};
  const roster = new Map([[dayShift.id,dayShift]]);
  const next = "2026-12-02";
  const days = calculateEmployeeDays({
    from:date, to:next, policy:{...policy,lateEarlyUnit:"second"}, shifts:roster, holidays:new Map(),
    assignments:new Map([[date,dayShift.id],[next,dayShift.id]]), departmentDefaultShiftId:null,
    employment:{startDate:null,endDate:null}, automaticAttendanceDates:new Set([next]),
    punches:[new Date(+at(date,"08:00")+12000),at(date,"18:00")], manual:new Map(),
    overtime:new Map([[date,120]]),overtimeWindows:new Map([[date,[{start:at(date,"16:00"),end:at(date,"18:00")}] ]])
  });
  const inputs = days.map(d => {
    const source = templateSourceDay({...d.result!, policySnapshot:JSON.parse(JSON.stringify({shiftParts:d.shiftParts,
      overtimeSpans:d.result!.overtimeSpans})), otNormalDayMinutes:d.result!.overtimeByKind.normalDay,
      otNormalNightMinutes:0},d.workDate,roster,[],templateCalendarValues(d.workDate,undefined,policy.workWeekdays),timezone);
    return {date:d.workDate, source};
  });
  const report = evaluateTemplateFormulas(compileTemplateFormulas([
    formula("ACTUAL_SECONDS","SUM(DATES!LATE_SECOND)"),
    formula("AUTO_SHIFTS","SUM(SHIFTS!IS_CHECKINOUT_AUTO)"),
    formula("PAID_HOURS","SUM(OVERTIMES!CAL_WORKHOUR)")
  ]),inputs,[date,next]);
  expect(report.month).toMatchObject({ACTUAL_SECONDS:12,AUTO_SHIFTS:1,PAID_HOURS:1});
});
