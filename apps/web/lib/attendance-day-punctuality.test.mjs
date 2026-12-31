import assert from "node:assert/strict";
import { test } from "node:test";
import { punctuality } from "./attendance-day-punctuality.ts";

const at = (time) => `2026-12-30T${time}:00+07:00`;
const day = { status: "missing_checkout", scheduledStart: at("08:30"), scheduledEnd: at("18:00"), checkIn: at("11:12"), checkOut: null, lateMinutes: 0, earlyMinutes: 0 };

test("does not call a late arrival on time when the exit punch is missing", () => {
  assert.equal(punctuality(day, "in"), "unknown");
  assert.equal(punctuality({ ...day, checkIn: at("08:25") }, "in"), "on_time");
  assert.equal(punctuality({ ...day, status: "missing_checkin", checkIn: null, checkOut: at("16:00") }, "out"), "unknown");
  assert.equal(punctuality({ ...day, status: "missing_checkin", checkIn: null, checkOut: at("18:05") }, "out"), "on_time");
});

test("trusts the minutes of a day that was judged, grace period included", () => {
  assert.equal(punctuality({ ...day, status: "on_time", checkIn: at("08:33"), checkOut: at("18:00") }, "in"), "on_time");
  assert.equal(punctuality({ ...day, status: "late", lateMinutes: 24 }, "in"), "violation");
  assert.equal(punctuality({ ...day, status: "late", lateMinutes: 24, checkOut: at("18:00") }, "out"), "on_time");
});
