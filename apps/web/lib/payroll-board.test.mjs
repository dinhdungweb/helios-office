import assert from "node:assert/strict";
import test from "node:test";
import { axisLabel, chartTicks, payrollBoard } from "./payroll-board.ts";

const now = new Date("2027-01-15T03:00:00Z");
const cycle = (name, status, createdAt, amount, employeeCount = 2, payrollMethod = "day_work") => ({
  name, status, createdAt, employeeCount, payrollMethod, totals: amount === null ? [] : [{ amount: String(amount), currency: "VND" }] });

test("the widgets use the conditions of 1Office and Vietnam dates", () => {
  const board = payrollBoard([
    // 31/12 18:00 UTC is already January in Vietnam.
    cycle("B", "locked", "2026-12-31T18:00:00Z", 5_000_000, 10),
    cycle("B", "approved", "2027-01-02T00:00:00Z", 3_000_000, 2),
    cycle("A", "draft", "2027-01-03T00:00:00Z", 2_000_000, 2, "piecework"),
    cycle("Nhỏ", "locked", "2026-12-05T00:00:00Z", 1_000_000, 2, null),
    cycle("Âm", "draft", "2026-12-06T00:00:00Z", -400_000),
    cycle("Trống", "draft", "2027-01-03T00:00:00Z", null, 0)
  ], now);
  assert.deepEqual([board.all, board.year, board.expected, board.previousMonth], [10_600_000, 8_000_000, 2_000_000, 600_000]);
  assert.deepEqual(board.byName, [{ label: "A", value: 2_000_000 }, { label: "B", value: 8_000_000 }]);
  assert.deepEqual(board.byMethod.map(({ label, value }) => [label, value]).sort(), [["Lương khoán", 2_000_000], ["Lương ngày công", 7_600_000], ["[Không xác định]", 1_000_000]].sort());
  assert.deepEqual(board.byPeopleThisMonth, [{ label: "2", value: 3_000_000 }, { label: "10", value: 5_000_000 }]);
  assert.deepEqual(board.byPeople, [{ label: "2", value: 4_000_000 }, { label: "10", value: 5_000_000 }]);
  assert.equal(board.month, 1);
});

test("other currencies are reported and never added to the VND totals", () => {
  const board = payrollBoard([{ ...cycle("U", "locked", "2027-01-02T00:00:00Z", null), totals: [{ amount: "900", currency: "USD" }] }], now);
  assert.deepEqual([board.all, board.otherCurrencies, board.byPeople], [0, true, []]);
});

test("the axis reads like 1Office", () => {
  assert.deepEqual(chartTicks(212_000_000).map(axisLabel), ["0", "50M", "100M", "150M", "200M", "250M"]);
  assert.equal(chartTicks(5_030_000_000).map(axisLabel).at(-1), "6 000M");
  assert.deepEqual(chartTicks(0), [0]);
  assert.deepEqual([axisLabel(2_500), axisLabel(1_500_000), axisLabel(10)], ["2.5k", "1.5M", "10"]);
});
