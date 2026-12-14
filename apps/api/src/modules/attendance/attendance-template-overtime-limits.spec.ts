import {compileTemplateFormulas,evaluateTemplateFormulas} from "./attendance-template-formulas";
import {limitKeywords} from "./attendance-template-limit-keywords";
import {overtimeHistoryFrom,overtimeLedger,paidParts,readsOvertimeLimits} from "./attendance-template-overtime-limits";
import {templateSourceDay} from "./attendance-template-sources";
import type {Shift} from "@prisma/client";

const timezone="Asia/Ho_Chi_Minh",date="2026-12-10";
const shift={id:"s",code:"HC",name:"HC",type:"fixed",startMinute:480,endMinute:1020,breakStartMinute:720,breakEndMinute:780,workUnits:1,segments:null} as unknown as Shift;
const raw={shiftId:"s",workedMinutes:480,workUnits:1,paidLeaveUnits:0,lateMinutes:0,earlyMinutes:0,status:"on_time",flags:[],
  overtimeMinutes:300,otNormalDayMinutes:240,otNormalNightMinutes:60,
  policySnapshot:{overtimeSpans:[{start:"2026-12-10T11:00:00Z",end:"2026-12-10T16:00:00Z"}],
    compensatoryMinutes:60,compensatorySpans:[{start:"2026-12-10T16:00:00Z",end:"2026-12-10T17:00:00Z"}]}};
const input={date,planned:480,parts:paidParts(raw,8,{},timezone)};
const formula=(expression:string,i:number)=>({scope:"MONTH",kind:"constant",key:"QA_"+i,label:"Result",result:"number",expression:"="+expression,personal:true,company:true,description:""});

it("reproduces 561 and approved 544 for all 31 monthly inputs, excluding compensatory leave",()=>{
  const keys=limitKeywords.filter(k=>k.scopes.includes("MONTH")&&k.key.startsWith("OVERTIME")).map(k=>k.key);
  expect(keys).toHaveLength(31);
  const formulas=compileTemplateFormulas(keys.map(formula));
  expect(readsOvertimeLimits(formulas)).toBe(true);
  const ledger=overtimeLedger([input],"standard",200,date);
  const values=ledger.yesterday(date);
  const source=templateSourceDay(raw,date,new Map([["s",shift]]),[],values,timezone,[],ledger);
  expect(source.overtimeParts).toHaveLength(3);
  const result=evaluateTemplateFormulas(formulas,[{date,values,source}],[date],undefined,ledger.period(date,date));
  expect(result.issues).toEqual([]);
  const expected:Record<string,number>={OVERTIME_HOUR_TOTAL:5,OVERTIME_HOUR_EXEMPT:4,OVERTIME_HOUR_BEYOND:1,OVERTIME_MAX_MONTH:40,OVERTIME_MAX_YEAR:200,
    OVERTIME_YEAR_HOUR_REMAIN:196,OVERTIME_YEAR_HOUR_TOTAL:5,OVERTIME_YEAR_HOUR_EXEMPT:4,OVERTIME_YEAR_HOUR_BEYOND:1,OVERTIME_OVER_DAY:1,
    OVERTIME_YEAR_BEYOND_NORMAL_NIGHT:1,OVERTIME_YEAR_EXEMPT_NORMAL_LIGHT:4,OVERTIME_BEYOND_NORMAL_NIGHT:1};
  keys.forEach((key,i)=>expect([key,result.month["QA_"+i]]).toEqual([key,expected[key]??0]));
  expect(ledger.yesterday("2026-12-11")).toEqual({OVERTIME_YESTERDAY:1,OVERTIME_YESTERDAY_TYPE:"NORMAL",OVERTIME_YESTERDAY_TIME_START:"18:00",OVERTIME_YESTERDAY_TIME_END:"23:00"});
  expect(ledger.yesterday("2026-12-12").OVERTIME_YESTERDAY).toBe(0);
});
it("keeps zeroes for the other 561 employees and loads history only when referenced",()=>{
  expect(Object.values(overtimeLedger([],"standard",200,date).period(date,date)).every(n=>n===0)).toBe(true);
  expect(readsOvertimeLimits(compileTemplateFormulas([formula("SUM(OVERTIMES!CAL_WORKHOUR_BEYOND)",0)]))).toBe(true);
  expect(readsOvertimeLimits(compileTemplateFormulas([formula("CAL_WORKDAY",0)]))).toBe(false);
  expect(overtimeHistoryFrom(date,{effectiveFrom:new Date("2026-08-01"),calculationFrom:"2026-10"})).toBe("2026-10-01");
});
it("carries used minutes across segments, resets in January and preserves previous day",()=>{
  const ledger=overtimeLedger([{...input,date:"2027-01-01"},input,{...input,date:"2026-12-31"}],"standard",300,"2026-12-01");
  expect(ledger.period("2026-12-12","2026-12-31")).toMatchObject({OVERTIME_YEAR_HOUR_REMAIN:292,OVERTIME_YEAR_HOUR_TOTAL:10,OVERTIME_YEAR_HOUR_BEFORE:0});
  expect(ledger.period("2027-01-01","2027-01-01")).toMatchObject({OVERTIME_YEAR_HOUR_REMAIN:296,OVERTIME_YEAR_HOUR_TOTAL:5});
  expect(ledger.yesterday("2027-01-01").OVERTIME_YESTERDAY).toBe(1);
});
it("does not double count simultaneous monthly and annual excess or alter paid time",()=>{
  const rows=Array.from({length:55},(_,i)=>({date:new Date(Date.UTC(2026,Math.floor(i/11),1+i%11)).toISOString().slice(0,10),planned:480,parts:[{WORKMINUTE:240,NIGHT:1,HOLIDAY:1}]}));
  const ledger=overtimeLedger(rows,"weekly",200,"2026-05-01");
  expect(ledger.period("2026-05-01","2026-05-31")).toMatchObject({OVERTIME_OVER_DAY:0,OVERTIME_OVER_MONTH:1,OVERTIME_OVER_YEAR:1,OVERTIME_YEAR_HOUR_REMAIN:0,
    OVERTIME_YEAR_HOUR_BEFORE:176,OVERTIME_YEAR_HOUR_TOTAL:220,OVERTIME_YEAR_EXEMPT_HOLIDAY_NIGHT:200,OVERTIME_YEAR_BEYOND_HOLIDAY_NIGHT:20});
});
it("applies both hazardous caps and avoids fabricating a missing time band",()=>{
  const ledger=overtimeLedger([input],"hazardous",200,date);
  expect(ledger.partValues(date,0)).toEqual({CAL_WORKHOUR_EXEMPT:1,CAL_WORKHOUR_BEYOND:3});
  const parts=paidParts({overtimeMinutes:240,policySnapshot:null},8,{},timezone);
  expect(overtimeLedger([{...input,planned:300,parts}],"hazardous",200,date).period(date,date)).toMatchObject({OVERTIME_YEAR_HOUR_EXEMPT:3,OVERTIME_YEAR_EXEMPT_NORMAL_LIGHT:null});
});
it("uses eight hours per unit for approved overtime without any shift as on 561",()=>{
  const source=templateSourceDay({...raw,workedMinutes:0,workUnits:0,shiftId:null},date,new Map(),[],{},timezone);
  const result=evaluateTemplateFormulas(compileTemplateFormulas([formula("CAL_WORKDAY_OVERTIME",0)]),[{date,source}],[date]);
  expect(result.month.QA_0).toBe(0.625);
  expect(result.issues).toEqual([]);
  const missing=templateSourceDay(raw,date,new Map(),[],{},timezone);
  expect(missing.overtimeParts[0].WORKDAY).toBeNull();
});
it("accepts the seven documented department aliases only in MONTH",()=>{
  const formulas=Array.from({length:7},(_,i)=>({...formula("DEPART_DEEP"+i,i),result:"text"}));
  expect(compileTemplateFormulas(formulas)).toHaveLength(7);
  expect(()=>compileTemplateFormulas([formula("DEPART_DEEP7",0)])).toThrow("DEPART_DEEP7");
  expect(()=>compileTemplateFormulas([formula("SUM(DATES!DEPART_DEEP0)",0)])).toThrow("DEPART_DEEP0");
});
it.each([
  ["default",null,4,1,196,0],
  ["standard",200,4,1,196,0],
  ["hazardous",300,1,4,299,3]
] as const)("matches 561 unassigned time from 18 to 23 with %s limits",(mode,annual,allowed,excess,balance,dayExcess)=>{
  const ledger=overtimeLedger([{...input,planned:0}],mode,annual,date);
  const values=ledger.yesterday(date);
  const source=templateSourceDay({...raw,shiftId:null,workedMinutes:0,workUnits:0},date,new Map(),[],values,timezone,[],ledger);
  const keys=["OVERTIME_HOUR_EXEMPT","OVERTIME_HOUR_BEYOND","OVERTIME_YEAR_HOUR_REMAIN","OVERTIME_MAX_YEAR","OVERTIME_BEYOND_NORMAL_LIGHT","OVERTIME_BEYOND_NORMAL_NIGHT"];
  const result=evaluateTemplateFormulas(compileTemplateFormulas(keys.map(formula)),[{date,source,values}],[date],undefined,ledger.period(date,date));
  expect(keys.map((_,i)=>result.month["QA_"+i])).toEqual([allowed,excess,balance,annual??200,dayExcess,1]);
  expect(result.issues).toEqual([]);
});

it("matches the 42 hours on Trial 561 with both 544 and 545 approved and no assigned shift", () => {
  // Nine 4-hour evenings, the 5-hour evening of the 10th, then a final hour on the 11th.
  // The first excess is at night (daily limit), the second in daylight (monthly limit).
  const days = Array.from({ length: 11 }, (_, index) => {
    const workDate = "2026-12-" + String(index + 1).padStart(2, "0");
    const hours = index === 9 ? 5 : index === 10 ? 1 : 4;
    const attendance = {
      ...raw, shiftId: null, workedMinutes: 0, workUnits: 0,
      overtimeMinutes: hours * 60,
      otNormalDayMinutes: Math.min(hours, 4) * 60,
      otNormalNightMinutes: hours === 5 ? 60 : 0,
      policySnapshot: { overtimeSpans: [{
        start: workDate + "T11:00:00Z", end: workDate + "T" + (11 + hours) + ":00:00Z"
      }] }
    };
    return { date: workDate, attendance, planned: 0, parts: paidParts(attendance, 8, {}, timezone) };
  });
  const from = "2026-12-01";
  const ledger = overtimeLedger([...days].reverse(), "default", null, from);
  const sources = days.map(({ date: workDate, attendance }) => {
    const values = ledger.yesterday(workDate);
    const source = templateSourceDay(attendance, workDate, new Map(), [], values, timezone, [], ledger);
    return { date: workDate, values, source };
  });
  const keys = [
    "OVERTIME_HOUR_TOTAL", "SUM(OVERTIMES!WORKDAY)", "OVERTIME_HOUR_EXEMPT", "OVERTIME_HOUR_BEYOND",
    "OVERTIME_YEAR_HOUR_REMAIN", "OVERTIME_MAX_YEAR", "OVERTIME_BEYOND_NORMAL_LIGHT", "OVERTIME_BEYOND_NORMAL_NIGHT"
  ];
  const result = evaluateTemplateFormulas(compileTemplateFormulas(keys.map(formula)), sources,
    days.map(d => d.date), undefined, ledger.period(from, "2026-12-31"));
  expect(result.issues).toEqual([]);
  expect(keys.map((_, i) => result.month["QA_" + i])).toEqual([42, 5.25, 40, 2, 160, 200, 1, 1]);
});

it("carries the four 40-hour months of Trial 546 into December without charging either excess hour twice", () => {
  const history = Array.from({ length: 40 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 7 + Math.floor(i / 10), i % 10 + 1)).toISOString().slice(0, 10),
    planned: 0,
    parts: [{ WORKMINUTE: 240, NIGHT: 0, HOLIDAY: 0, LEAVEDAY: 0 }]
  }));
  const december = Array.from({ length: 11 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 11, i + 1)).toISOString().slice(0, 10),
    planned: 0,
    parts: i === 9 ? input.parts : [{ WORKMINUTE: i === 10 ? 60 : 240, NIGHT: 0, HOLIDAY: 0, LEAVEDAY: 0 }]
  }));
  const ledger = overtimeLedger([...history, ...december], "default", null, "2026-12-01");
  const remaining = ["08", "09", "10", "11", "12"].map(month =>
    ledger.period("2026-" + month + "-01", "2026-" + month + "-11").OVERTIME_YEAR_HOUR_REMAIN);
  expect(remaining).toEqual([160, 120, 80, 40, 0]);
  expect(ledger.period("2026-12-01", "2026-12-31")).toMatchObject({
    OVERTIME_YEAR_HOUR_BEFORE: 160, OVERTIME_YEAR_HOUR_TOTAL: 202, OVERTIME_YEAR_HOUR_EXEMPT: 200,
    OVERTIME_YEAR_HOUR_BEYOND: 2, OVERTIME_YEAR_BEYOND_NORMAL_LIGHT: 1, OVERTIME_YEAR_BEYOND_NORMAL_NIGHT: 1
  });
});

it("Trial 547 uses up the annual allowance four hours before the monthly limit",()=>{
  const ordinary = (date:string,hours=4) => ({
    date, planned:0, parts:[{WORKMINUTE:60*hours,NIGHT:0,HOLIDAY:0,LEAVEDAY:0}]
  });
  const days = [ordinary("2026-07-15")];
  for (const month of ["08","09","10","11","12"]) {
    for (let d=1;d<=(month==="12"?9:10);d++) days.push(ordinary("2026-"+month+"-"+String(d).padStart(2,"0")));
  }
  const ledger=overtimeLedger([...days,input,ordinary("2026-12-11",1)],"default",null,"2026-12-01");
  expect(["07","08","09","10","11","12"].map(m=>
    ledger.period("2026-"+m+"-01","2026-"+m+"-28").OVERTIME_YEAR_HOUR_REMAIN
  )).toEqual([196,156,116,76,36,0]);
  expect(ledger.period("2026-12-01","2026-12-31")).toMatchObject({
    OVERTIME_YEAR_HOUR_TOTAL:206,OVERTIME_YEAR_HOUR_BEFORE:164,
    OVERTIME_YEAR_HOUR_EXEMPT:200,OVERTIME_YEAR_HOUR_BEYOND:6,
    OVERTIME_YEAR_BEYOND_NORMAL_LIGHT:5,OVERTIME_YEAR_BEYOND_NORMAL_NIGHT:1
  });
});

it.each([[0,5.25,0.125],[0.5,2.625,0.0625],[0.125,0.65625,0.015625]])(
  "Trial 568 uses block %s once, preserving minutes, hours and ordinary credit",
  (block,expected,oneHour)=>{
    const expressions=["UNIT_BLOCK",...["WORKDAY","CAL_WORKDAY","WORKMINUTE","WORKHOUR","CAL_WORKHOUR"].map(k=>"SUM(OVERTIMES!"+k+")")];
    const cells=[...Array<number>(9).fill(240),300,60,0].map((overtimeMinutes,i)=>{
      const date="2026-12-"+String(i+1).padStart(2,"0");
      const day={...raw,shiftId:null,workedMinutes:0,workUnits:0,policySnapshot:null,
        otNormalDayMinutes:overtimeMinutes,otNormalNightMinutes:0,overtimeMinutes};
      const credits:Record<string,number>=overtimeMinutes?{}:{CAL_WORKDAY_MISSION:1,CAL_WORKHOUR_MISSION:8,CAL_WORKMINUTE_MISSION:480};
      return {date,source:{...day,templateValues:credits}};
    });
    const data=evaluateTemplateFormulas(compileTemplateFormulas(expressions.map(formula)),cells,cells.map(c=>c.date),undefined,{UNIT_BLOCK:block});
    expect(data.issues).toEqual([]);
    expect(expressions.map((_,i)=>data.month["QA_"+i])).toEqual([block,5.25,expected,2520,42,42]);
    expect(data.days[10].values?.CAL_WORKDAY).toBe(oneHour);
    expect(data.month).toMatchObject({CAL_WORKDAY:1+expected,CAL_WORKHOUR:50});
  }
);
