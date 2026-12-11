import type {Shift} from "@prisma/client";
import {templateAbsenceHours, templateRequestWindows} from "./attendance-template-request-hours";

const timezone = "Asia/Ho_Chi_Minh";
const shift = {id: "s", type: "fixed", startMinute: 480, endMinute: 1020, breakStartMinute: 720, breakEndMinute: 780, segments: null} as Shift;
const day = {employeeId: "e", workDate: new Date("2026-12-02"), shiftId: "s", scheduledStart: new Date("2026-12-02T01:00:00Z"), scheduledEnd: new Date("2026-12-02T10:00:00Z"), policySnapshot: null};
describe("approved absence working hours", () => {
  it("clips to work spans and excludes lunch without changing registered duration", () => {
    const windows = templateRequestWindows([day], new Map([[shift.id, shift]]));
    expect(templateAbsenceHours(windows, "e", "2026-12-02", "11:30", "13:30", timezone)).toBe(1);
    expect(templateAbsenceHours(windows, "e", "2026-12-02", "12:00", "13:00", timezone)).toBe(0);
    expect(templateAbsenceHours(windows, "e", "2026-12-02", "07:00", "18:00", timezone)).toBe(8);
  });
  it("excludes multi-part gaps and unions overlapping assigned shifts", () => {
    const split = {...shift, segments: [{startMinute: 480, endMinute: 660, workUnits: 0.5}, {startMinute: 840, endMinute: 1020, workUnits: 0.5}]};
    const source = {...day, policySnapshot: {shiftParts: [day, day]}};
    const windows = templateRequestWindows([source], new Map([[shift.id, split]]));
    expect(templateAbsenceHours(windows, "e", "2026-12-02", "10:00", "15:00", timezone)).toBe(2);
  });
  it("uses recorded overnight instants rather than attaching early hours to the wrong date", () => {
    const overnight = {...shift, startMinute: 1320, endMinute: 360, breakStartMinute: 120, breakEndMinute: 180};
    const source = {...day, scheduledStart: new Date("2026-12-02T15:00:00Z"), scheduledEnd: new Date("2026-12-02T23:00:00Z")};
    const windows = templateRequestWindows([source], new Map([[shift.id, overnight]]));
    expect(templateAbsenceHours(windows, "e", "2026-12-02", "22:00", "23:00", timezone)).toBe(1);
    expect(templateAbsenceHours(windows, "e", "2026-12-02", "01:00", "02:00", timezone)).toBe(0);
  });
  it("does not fabricate hours for missing, flexible, changed or invalid schedules", () => {
    expect(templateAbsenceHours(undefined, "e", "2026-12-02", "08:00", "09:00", timezone)).toBeNull();
    for (const value of [new Map<string, Shift>(), new Map([["s", {...shift, type: "flexible" as const}]]), new Map([["s", {...shift, endMinute: 1080}]])]) {
      expect(templateAbsenceHours(templateRequestWindows([day], value), "e", "2026-12-02", "08:00", "09:00", timezone)).toBeNull();
    }
    const windows = templateRequestWindows([day], new Map([["s", shift]]));
    expect(templateAbsenceHours(windows, "e", "2026-12-02", "08:60", "09:30", timezone)).toBeNull();
  });
  it("uses daily clocks for an unambiguous legacy single shift, never for multiple shifts",()=>{
    const legacy={...day,policySnapshot:{shiftParts:[{shiftId:"s"}]}};
    expect(templateAbsenceHours(templateRequestWindows([legacy],new Map([["s",shift]])),"e","2026-12-02","11:30","13:30",timezone)).toBe(1);
    const ambiguous={...day,policySnapshot:{shiftParts:[{shiftId:"s"},{shiftId:"s"}]}};
    expect(templateAbsenceHours(templateRequestWindows([ambiguous],new Map([["s",shift]])),"e","2026-12-02","11:30","13:30",timezone)).toBeNull();
    expect(templateAbsenceHours(templateRequestWindows([day],new Map([["s",{...shift,startMinute:540,endMinute:1080}]])),"e","2026-12-02","11:30","13:30",timezone)).toBeNull();
  });
});
