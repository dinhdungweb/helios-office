import { test } from "node:test";
import assert from "node:assert/strict";
import { readBoard, shapes, metricKeys, defaults } from "./contract-preferences.ts";
test("CT-02 supports six composite layouts and 14 distinct presets", () => {
  assert.equal(shapes.filter((s) => s.top).length, 6);
  assert.equal(new Set(metricKeys).size, 14);
});
test("CT-02 persists chart preferences and duplicates without retaining server results", () => {
  const rows = [
    ["signed", "signed#1", "general"],
    ["discussion", "files"]
  ];
  const config = { label: "Hợp đồng mới", description: "Tháng này", kind: "number", color: "#2255aa" };
  const input = { shape: "2 cột", rows, settings: { signed: { ...config, amount: 180 }, invalid: config } };
  const saved = readBoard(JSON.stringify(input));
  assert.deepEqual(saved.rows, rows);
  assert.deepEqual(saved.settings, { signed: config });
  for (const id of ["general#1", "__proto__", "signed#abc", "unknown#4"]) {
    assert.deepEqual(readBoard(JSON.stringify({ ...input, rows: [["general", id], []] })).rows, defaults.widgets);
  }
});
