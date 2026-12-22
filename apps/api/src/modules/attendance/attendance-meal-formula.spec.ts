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

describe("AT-37 meal calculations after an attendance correction", () => {
  const split = {
    ...day, flags: ["manual", "multiple_shifts"], overtimeMinutes: 120,
    policySnapshot: { shiftParts: [
      { ...source, workedMinutes: 120, workUnits: 0.25 },
      { ...source, workedMinutes: 360, workUnits: 0.75 }
    ] }
  };
  it("retains the actual shifts when only overtime was corrected", () => {
    expect(mealForAttendanceDay(split, shift, overtime))
      .toEqual({ shift: 1, overtime: 1, total: 2, issue: null });
    expect(mealForAttendanceDay({ ...split, overtimeMinutes: 10 }, shift, overtime))
      .toEqual({ shift: 1, overtime: 0, total: 1, issue: null });
  });
  it.each([{ workedMinutes: 310 }, { workUnits: 0.75 }, { status: "absent" }, { lateMinutes: 15 }])(
    "does not invent per-shift values after a daily override %p", change => {
      expect(mealForAttendanceDay({ ...split, ...change }, shift, overtime))
        .toMatchObject({ shift: null, total: null, issue: expect.stringContaining("nhiều ca") });
    });
  it("uses the corrected day when there was exactly one shift", () => {
    const edited = { ...day, workedMinutes: 240, flags: ["manual"], policySnapshot: { shiftParts: [source] } };
    expect(mealForAttendanceDay(edited, shift, overtime)).toEqual({ shift: 0, overtime: 1, total: 1, issue: null });
  });
});

it.each([[480, 0, 0], [0, 480, 1]])(
  "AT-37 counts the corrected shift after a change from %i to %i minutes",
  (original, corrected, expected) => {
    const edited = { ...day, flags: ["manual"], workedMinutes: corrected,
      policySnapshot: { shiftParts: [{ ...source, workedMinutes: original }] } };
    expect(mealAttendanceCount(edited)).toMatchObject({ planned: 1, shift: expected });
  }
);

it("AT-37 clears the worked marker when a multi-shift day is corrected to zero", () => {
  const edited = { ...day, workedMinutes: 0, workUnits: 0, status: "absent",
    flags: ["manual", "multiple_shifts"], policySnapshot: { shiftParts: [source, source] } };
  expect(mealAttendanceCount(edited)).toEqual({ planned: 2, shift: 0, overtime: 1, absent: true });
  expect(mealForAttendanceDay(edited, shift, overtime)).toMatchObject({
    issue: expect.stringContaining("nhiều ca"), shift: null, overtime: 1,
  });
});

it("AT-37 keeps the 1|0 attendance marker distinct from zero meal units on Trial 552", () => {
  const overnight = { ...day, shiftId: "CA_C", overtimeMinutes: 0 };
  expect(mealAttendanceCount(overnight)).toMatchObject({ planned: 1, shift: 1, overtime: 0 });
  expect(mealForAttendanceDay(overnight, compileMealFormula("0", "shift"), compileMealFormula("0", "overtime")))
    .toEqual({ shift: 0, overtime: 0, total: 0, issue: null });
});
