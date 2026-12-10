import {compileMealFormula,mealAttendanceCount,mealForAttendanceDay} from "./attendance-meal-formula";
const source={shiftId:"shift-1",workedMinutes:480,workUnits:1,paidLeaveUnits:0,lateMinutes:0,earlyMinutes:0,status:"on_time"};
const day={...source,overtimeMinutes:150,policySnapshot:null,flags:[]};
const shift=compileMealFormula("IF(WORKED_MINUTES >= 360,1,0)","shift");
const overtime=compileMealFormula("IF(OVERTIME_MINUTES >= 120,1,0)","overtime");
describe("configured meal formula",()=>{
  it("defaults to zero without a configured formula",()=>expect(mealForAttendanceDay(day,compileMealFormula("0","shift"),compileMealFormula("0","overtime"))).toEqual({shift:0,overtime:0,total:0,issue:null}));
  it("uses each actual shift and approved overtime",()=>expect(mealForAttendanceDay({...day,policySnapshot:{shiftParts:[{...source,workedMinutes:240},{...source,workedMinutes:420}]}},shift,overtime)).toEqual({shift:1,overtime:1,total:2,issue:null}));
  it("does not invent a breakdown for a historical multi-shift day",()=>expect(mealForAttendanceDay({...day,policySnapshot:{shiftCode:"A + B"}},shift,overtime)).toEqual({shift:null,overtime:1,total:null,issue:expect.any(String)}));
  it("counts no meals for day off without a shift or approved overtime",()=>expect(mealForAttendanceDay({...day,shiftId:null,overtimeMinutes:0},shift,overtime)).toEqual({shift:0,overtime:0,total:0,issue:null}));
  it("rejects unknown and cross-scope keywords",()=>expect(()=>compileMealFormula("OVERTIME_MINUTES","shift")).toThrow());
  it("marks invalid runtime outputs as incomplete rather than zero",()=>expect(mealForAttendanceDay(day,compileMealFormula("-1","shift"),overtime)).toEqual({shift:null,overtime:1,total:null,issue:expect.any(String)}));
});
describe("meal attendance count (a|b)",()=>{
  it("counts a worked single shift",()=>expect(mealAttendanceCount({...day,overtimeMinutes:0})).toEqual({planned:1,shift:1,overtime:0,absent:false}));
  it("keeps an absent shift planned but not worked",()=>expect(mealAttendanceCount({...day,workedMinutes:0,status:"absent",overtimeMinutes:0})).toEqual({planned:1,shift:0,overtime:0,absent:true}));
  it("counts worked parts of a split day and one overtime session",()=>expect(mealAttendanceCount({...day,policySnapshot:{shiftParts:[{workedMinutes:240},{workedMinutes:0}]}})).toEqual({planned:2,shift:1,overtime:1,absent:false}));
  it("has nothing planned without a shift",()=>expect(mealAttendanceCount({...day,shiftId:null,overtimeMinutes:0})).toEqual({planned:0,shift:0,overtime:0,absent:false}));
});
