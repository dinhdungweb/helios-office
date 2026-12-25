import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("ts-node").register({ transpileOnly: true, skipProject: true, compilerOptions: { module: "CommonJS", moduleResolution: "node" } });
const { penaltyDisplay } = require("./attendance-day-penalties.ts");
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
