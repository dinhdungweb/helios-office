import {templateOvertimeSpans} from "./attendance-template-overtime-spans";
const tz="Asia/Ho_Chi_Minh";
const span=(start:string,end:string)=>({start:new Date(start+"+07:00").toISOString(),end:new Date(end+"+07:00").toISOString()});
describe("AT-27 overtime clock provenance",()=>{
 it("preserves disjoint windows and splits the night boundary without adding hours",()=>{
  const rows=templateOvertimeSpans([span("2026-12-08T18:00","2026-12-08T19:00"),span("2026-12-08T21:00","2026-12-08T23:00")],{overtimeMinutes:180,otNormalDayMinutes:120,otNormalNightMinutes:60},8,{DATE:"2026-12-08"},tz)!;
  expect(rows).toHaveLength(3);
  expect(rows.map(row=>[row.START,row.END,row.NIGHT,row.WORKHOUR])).toEqual([["18:00:00","19:00:00",0,1],["21:00:00","22:00:00",0,1],["22:00:00","23:00:00",1,1]]);
  expect(rows.reduce((sum,row)=>sum+Number(row.WORKDAY),0)).toBe(0.375);
 });
 it("keeps the next date on overnight timestamps and day type from the engine",()=>{
  const rows=templateOvertimeSpans([span("2026-12-08T23:00","2026-12-09T01:00")],{overtimeMinutes:120,otRestDayMinutes:0,otRestNightMinutes:120},8,{},tz)!;
  expect(rows.map(row=>[row.TIME_START,row.TIME_END])).toEqual([["2026-12-08 23:00:00","2026-12-09 01:00:00"]]);
  expect(rows.every(row=>row.LEAVEDAY===1&&row.HOLIDAY===0)).toBe(true);
 });
 it("rejects old data, overlapping spans and a manual total that cannot be timed",()=>{
  const day={overtimeMinutes:120,otNormalDayMinutes:120,otNormalNightMinutes:0};
  expect(templateOvertimeSpans(null,day,8,{},tz)).toBeNull();
  expect(templateOvertimeSpans([span("2026-12-08T18:00","2026-12-08T19:00")],day,8,{},tz)).toBeNull();
  expect(templateOvertimeSpans([span("2026-12-08T18:00","2026-12-08T20:00"),span("2026-12-08T19:00","2026-12-08T20:00")],day,8,{},tz)).toBeNull();
 });
});

it("preserves seconds for hour formulas while validating whole-minute OT buckets", () => {
  const rows = templateOvertimeSpans([span("2026-12-08T18:00", "2026-12-08T19:26:10")],
    { overtimeMinutes: 86, otNormalDayMinutes: 86, otNormalNightMinutes: 0 }, 8, {}, tz)!;
  expect(rows[0]).toMatchObject({ WORKMINUTE: 86, OVERTIME_MINUTES: 86 });
  expect(rows[0].WORKHOUR).toBeCloseTo(5170 / 3600, 8);
  expect(Number(Number(rows[0].WORKHOUR).toFixed(2)) / 8).toBe(0.18);
});

it("keeps untagged zero-minute overrides empty and rejects inconsistent subminute provenance", () => {
  const window = span("2026-12-08T18:00", "2026-12-08T18:00:21");
  const day = { overtimeMinutes: 0 };
  expect(templateOvertimeSpans([window], day, 8, {}, tz)).toEqual([]);
  expect(templateOvertimeSpans([{ ...window, subminuteKind: "rest" }], day, 8, {}, tz)?.[0])
    .toMatchObject({ LEAVEDAY: 1, HOLIDAY: 0, WORKMINUTE: 0 });
  expect(templateOvertimeSpans([{ ...span("2026-12-08T18:00", "2026-12-08T18:01"), subminuteKind: "normal" }],
    day, 8, {}, tz)).toEqual([]);
});
