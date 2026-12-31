import { toRequestInputs } from "./attendance-calculation.service";
import { clockDetails } from "./attendance-template-detail";
import { loadTemplateExtraSources } from "./attendance-template-extra-sources";
import { compileTemplateFormulas, evaluateTemplateFormulas, type TemplateExtraRows } from "./attendance-template-formulas";
import type { CalculationTrace } from "./calculation-data";

const first = "2026-12-21", next = "2026-12-22", zone = "Asia/Ho_Chi_Minh";
const at = (date: string, time: string) => new Date(date + "T" + time + ":00+07:00");
const shift = {
  shiftId: "am", workedMinutes: 240, workUnits: 0.5, paidLeaveUnits: 0, lateMinutes: 0, earlyMinutes: 0,
  status: "on_time", overtimeMinutes: 0, flags: [] as string[], policySnapshot: null
};
const charge = {
  scope: "SHIFTS", key: "CAL_FINE_NO_CHECKINOUT", label: "QA", kind: "formula", expression: '=IF(CHECKINOUT_REASON="NO_FINGER",50000,0)',
  personal: true, company: true, description: "", result: "number"
};
async function approved(payload: object, logs = false) {
  const request = { findMany: jest.fn().mockResolvedValue([{ requesterId: "e", type: "checkin_out", payload }]) };
  const attendanceRawLog = { findMany: jest.fn().mockResolvedValue([]) };
  const result = await loadTemplateExtraSources({ request, attendanceRawLog } as never, ["e"], first, next, next, zone,
    new Set(logs ? ["CHECKINOUTS"] : ["CORRECTIONS"]));
  expect(request.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: expect.objectContaining({ status: "approved", requesterId: { in: ["e"] }, type: { in: ["checkin_out"] } })
  }));
  if (!logs) expect(attendanceRawLog.findMany).not.toHaveBeenCalled();
  return result.get("e") ?? new Map<string, TemplateExtraRows>();
}

describe("LV-20 / AT-27 · approved punch corrections", () => {
  it("separates approved In and Out instants from punches supplied by overtime", () => {
    const checkIn = at(first, "14:48"), checkOut = at(next, "08:11");
    const correction = { type: "explanation", paid: null, workDate: new Date(first), checkIn, checkOut };
    const data = toRequestInputs([correction, { ...correction, type: "overtime", checkIn: at(first, "18:00"),
      checkOut: at(first, "19:00"), sourceRequestId: "o" }], { overtimePunchRequests: new Set(["o"]) });
    expect(data.explanationCheckins).toEqual(new Set([+checkIn]));
    expect(data.explanationCheckouts).toEqual(new Set([+checkOut]));
    expect(data.explanations.get(first)).toHaveLength(4);
  });

  it("counts a forgotten exit only on its shift and respects a template counter override", async () => {
    const extras = await approved({ date: first, checkOut: "16:49", reasonCode: "NO_FINGER", fined: false });
    const parts = [{ ...shift, checkOut: at(first, "12:00") },
      { ...shift, shiftId: "pm", checkOut: at(first, "16:49").toISOString(), flags: ["explained"] }];
    const source = { ...shift, flags: ["multiple_shifts"], policySnapshot: { shiftParts: parts } };
    const cells = [{ date: first, source, values: { CHECKINOUT_REASON: "NO_FINGER" } }];
    let trace!: CalculationTrace;
    const counted = evaluateTemplateFormulas(compileTemplateFormulas([charge]), cells, [first], undefined, {}, extras, t => { trace = t; });
    expect(counted.issues).toEqual([]);
    expect([0, 1].map(i => trace.read("SHIFTS", i, "NO_CHECKINOUT_NUMBER"))).toEqual([0, 1]);
    expect([0, 1].map(i => trace.read("SHIFTS", i, "CAL_FINE_NO_CHECKINOUT"))).toEqual([0, 50000]);
    expect(counted.figure("NO_CHECKINOUT")).toBe(1);
    expect(counted.figure("CAL_FINE")).toBe(50000);
    const override = compileTemplateFormulas([{ ...charge, key: "NO_CHECKINOUT_NUMBER", expression: "=0" }]);
    expect(evaluateTemplateFormulas(override, cells, [first], undefined, {}, extras).figure("NO_CHECKINOUT")).toBe(0);
  });

  it("keeps the overnight exit on its calendar day but counts and charges only the work date", async () => {
    const extras = await approved({ date: first, checkOut: "06:00", checkOutNextDay: true, reasonCode: "NO_FINGER" }, true);
    const punches = extras.get(next)?.CHECKINOUTS ?? [];
    expect(punches).toMatchObject([{ TIME: "06:00", DATE: next, TYPE: "APP", REASON: "NO_FINGER" }]);
    const dates = [first, next];
    const cells = dates.map(date => ({ date, source: shift, values: clockDetails(extras.get(date)?.CHECKINOUTS ?? [], date, []) }));
    expect(cells[1].values.CHECK_FIRST).toBe(next + " 06:00:00");
    let trace!: CalculationTrace;
    const result = evaluateTemplateFormulas(compileTemplateFormulas([charge]), cells, dates, undefined, {}, extras, t => { trace = t; });
    expect(result.issues).toEqual([]);
    expect([0, 1].map(i => trace.read("DATES", i, "CHECKINOUT_REASON"))).toEqual(["NO_FINGER", ""]);
    expect([0, 1].map(i => trace.read("DATES", i, "NO_CHECKINOUT"))).toEqual([1, 0]);
    expect(result.figure("CAL_FINE")).toBe(50000);
  });

  it.each(["FAIL_MACHINE", "MISSION", "PRIVATE"])("does not count %s as a forgotten punch", async reasonCode => {
    const extras = await approved({ date: first, checkIn: "08:09", reasonCode, reason: "PRIVATE", fined: true });
    const report = evaluateTemplateFormulas(compileTemplateFormulas([charge]), [{ date: first, source: shift,
      values: { CHECKINOUT_REASON: "" } }], [first], undefined, {}, extras);
    expect(report.issues).toEqual([]);
    expect(report.figure("NO_CHECKINOUT")).toBe(0);
    expect(report.figure("CAL_FINE")).toBe(0);
    expect(JSON.stringify([...extras])).not.toContain("PRIVATE");
  });
});
