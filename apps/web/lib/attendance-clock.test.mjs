import assert from "node:assert/strict";
import test from "node:test";
import { clockLabel } from "./attendance-clock.ts";

test("AT-50 Định dạng thời gian: 24 giờ by default, 12 giờ with AM/PM", () => {
  const value = "2026-12-10T10:05:00.000Z"; // 17:05 in Asia/Ho_Chi_Minh
  assert.equal(clockLabel(value), "17:05");
  assert.equal(clockLabel(value, "24h"), "17:05");
  assert.equal(clockLabel(value, "12h"), "05:05 PM");
  assert.equal(clockLabel("2026-12-09T17:30:00.000Z", "24h"), "00:30");
  assert.equal(clockLabel("2026-12-09T17:30:00.000Z", "12h"), "12:30 AM");
  assert.equal(clockLabel("not a date"), "");
});
