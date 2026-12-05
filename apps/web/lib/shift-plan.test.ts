import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildShiftPlan } from "./shift-plan";
const people = [{ id: "qa", startDate: "2026-12-01", endDate: null }];
const row = (slots: Record<string, string>, date = "2026-12-13") => ({ id: "r1", employeeIds: ["qa"], date, slots });
describe("AT-31 form schedule expansion", () => {
  it("maps weekdays and alternate Saturdays without clearing blanks", () => {
    const cells = buildShiftPlan("weekly", "2026-12-01", "2026-12-31", 3, [row({ mon: "hc", "sat-odd": "morning", "sat-even": "off" })], people);
    assert.equal(cells.find((c) => c.date === "2026-12-05")?.shiftId, "morning");
    assert.equal(cells.find((c) => c.date === "2026-12-12")?.shiftId, null);
    assert.equal(cells.find((c) => c.date === "2026-12-19")?.shiftId, "morning");
    assert.equal(cells.find((c) => c.date === "2026-12-01"), undefined);
  });
  it("supports fixed date, repeat cycle and date-specific range", () => {
    assert.deepEqual(buildShiftPlan("fixed", "", "", 3, [row({ fixed: "hc" })], people), [{ employeeId: "qa", date: "2026-12-13", shiftId: "hc" }]);
    assert.deepEqual(buildShiftPlan("cycle", "2026-12-01", "2026-12-04", 2, [row({ 0: "hc", 1: "off" })], people).map((c) => c.shiftId), ["hc", null, "hc", null]);
    assert.deepEqual(buildShiftPlan("range", "2026-12-01", "2026-12-02", 2, [row({ "2026-12-02": "hc" })], people), [{ employeeId: "qa", date: "2026-12-02", shiftId: "hc" }]);
  });
  it("rejects conflicting rows and skips days outside employment", () => {
    assert.throws(() => buildShiftPlan("fixed", "", "", 3, [row({ fixed: "hc" }), row({ fixed: "off" })], people), /hai ca/);
    assert.throws(() => buildShiftPlan("weekly", "2026-12-01", "", 3, [row({ mon: "hc" })], people), /Đến ngày/);
    assert.throws(() => buildShiftPlan("fixed", "", "", 3, [row({ fixed: "hc" }, "2026-11-30")], people), /ít nhất một ca/);
  });
});
