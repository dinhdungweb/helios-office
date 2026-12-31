import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("ts-node").register({ transpileOnly: true, skipProject: true, compilerOptions: { module: "CommonJS", moduleResolution: "node" } });
const { penaltyDisplay, penaltyRows } = require("./attendance-day-penalties.ts");
const late = { key: "CAL_FINE_LATE", label: "Tiền phạt đi muộn", amount: 32000, unit: "₫" };

test("matches the Trial penalty tab and line for an unexcused absence", () => {
  const key = "CAL_FINE_LEAVE_NOREASON";
  assert.deepEqual(penaltyDisplay([{ key, label: "Tiền phạt nghỉ không lý do", amount: 500000, unit: "₫" }]), {
    tabLabel: "Phạt (1)", lines: [{ key, text: "Phạt tiền do nghỉ không lý do: 500,000" }]
  });
});

test("counts each nonzero charge once and keeps fractional workdays", () => {
  const units = { key: "CAL_WORKDAY_SOON", label: "Công phạt về sớm", amount: 0.125, unit: "công" };
  const result = penaltyDisplay([late, units, { ...late, amount: 0 }]);
  assert.equal(result.tabLabel, "Phạt (2)");
  assert.deepEqual(result.lines.map(line => line.text), ["Phạt tiền do đi muộn: 32,000", "Phạt công do về sớm: 0.125"]);
});

test("no badge for zero or failed formulas, but errors are not empty results", () => {
  assert.deepEqual(penaltyDisplay([{ ...late, amount: 0 }]), { tabLabel: "Phạt", lines: [] });
  const error = penaltyDisplay([{ ...late, amount: null }]);
  assert.equal(error.tabLabel, "Phạt");
  assert.equal(error.lines[0].text, "Phạt tiền do đi muộn: Không tính được");
});

const early = { key: "CAL_FINE_SOON", label: "Tiền phạt về sớm", amount: 5000, unit: "₫" };
const time = { lateMinutes: 16, earlyMinutes: 70 };

test("pairs each monetary violation with its own duration and preserves the count", () => {
  const result = penaltyDisplay([early, late], time);
  assert.equal(result.tabLabel, "Phạt (2)");
  assert.deepEqual(result.lines.map(line => line.text), [
    "Phạt tiền do về sớm: 5,000\u00a0(1 giờ 10 phút)",
    "Phạt tiền do đi muộn: 32,000\u00a0(16 phút)"
  ]);
});

test("matches Trial 589 for zero seconds and preserves exact seconds over several shifts", () => {
  const zero = { lateMinutes: 0, earlyMinutes: 0 };
  assert.equal(penaltyDisplay([{ ...late, amount: 24690 }], zero).lines[0].text, "Phạt tiền do đi muộn: 24,690\u00a0(0 giây)");
  const parts = [{ lateMinutes: 0, lateSeconds: 28 }, { lateMinutes: 0, lateSeconds: 37 }];
  assert.match(penaltyDisplay([late], zero, parts).lines[0].text, /\(1 phút 5 giây\)$/);
  assert.match(penaltyDisplay([early], zero, [{ earlyMinutes: 0, earlySeconds: 21 }]).lines[0].text, /\(21 giây\)$/);
  assert.match(penaltyDisplay([late], time, parts).lines[0].text, /\(16 phút\)$/);
});

test("does not append time to other penalties, formula failures or missing data", () => {
  const other = [
    { key: "CAL_FINE_LEAVE_NOREASON", label: "Tiền phạt nghỉ không lý do", amount: 500000, unit: "₫" },
    { key: "CAL_FINE_NO_CHECKINOUT", label: "Tiền phạt quên check in/out", amount: 50000, unit: "₫" },
    { key: "CAL_WORKDAY_LATE", label: "Công phạt đi muộn", amount: 0.25, unit: "công" },
    { ...late, amount: null }
  ];
  assert.deepEqual(penaltyDisplay(other, time), penaltyDisplay(other));
  assert.deepEqual(penaltyDisplay([{ ...late, amount: 0 }], time), { tabLabel: "Phạt", lines: [] });
  assert.equal(penaltyDisplay([late]).lines[0].text, "Phạt tiền do đi muộn: 32,000");
});

test("the personal day popup puts the reason and the amount in two columns", () => {
  assert.deepEqual(penaltyRows([{ ...late, amount: 48000 }, { ...early, amount: 0 }], { lateMinutes: 24, earlyMinutes: 0 }),
    [{ key: "CAL_FINE_LATE", label: "Phạt tiền đi muộn", value: "48,000 (24 phút)" }]);
  assert.equal(penaltyRows([{ ...late, amount: null }])[0].value, "Không tính được");
});
