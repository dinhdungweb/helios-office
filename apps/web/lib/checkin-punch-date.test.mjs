import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("ts-node").register({ transpileOnly: true, skipProject: true, compilerOptions: { module: "CommonJS", moduleResolution: "node" } });
const { punchDay, checkOutDates, pairedCheckOutDate } = require("./checkin-punch-date.ts");

const previous = { date: "2026-12-23", shift: { code: "CA_C", startMinute: 1320, endMinute: 360 } };
const date = "2026-12-24";
const off = { date, shift: null };

test("Trial 333: a single request shows the exit on its calendar day, including while reopening", () => {
  assert.equal(pairedCheckOutDate("2026-12-21", "22:09", "05:49"), "2026-12-22");
  assert.equal(pairedCheckOutDate("2026-12-21", "22:09", "05:49", previous.shift), "2026-12-22");
  assert.equal(pairedCheckOutDate("2026-12-31", "22:09", "00:00", previous.shift), "2027-01-01");
  assert.equal(pairedCheckOutDate("2026-12-21", "22:09", "23:59", previous.shift), "2026-12-21");
  assert.equal(pairedCheckOutDate("2026-12-21", "08:09", "16:49"), "2026-12-21");
  assert.equal(pairedCheckOutDate("2026-12-21", "22:00", "22:00"), "2026-12-22");
});

test("adding the missing direction retains a night shift before the other time is filled", () => {
  assert.equal(pairedCheckOutDate(previous.date, "", "05:49", previous.shift), date);
  assert.equal(pairedCheckOutDate(previous.date, "22:09", "", previous.shift), date);
  assert.equal(pairedCheckOutDate(previous.date, "", "23:00", previous.shift), previous.date);
  assert.equal(pairedCheckOutDate(previous.date, "", ""), previous.date);
});

test("Trial 332: an early exit on a free day picks the preceding night only", () => {
  assert.deepEqual(checkOutDates(date, "05:49", off, previous), {
    dates: [{ value: previous.date, code: "CA_C" }], workDate: previous.date
  });
  assert.equal(checkOutDates(date, "17:00", off, previous).workDate, date);
  assert.equal(checkOutDates(date, "", off, previous).dates.length, 0);
  assert.equal(checkOutDates(date, "05:49", off, null).workDate, date);
});

test("disambiguates consecutive shifts and clears a stale selection", () => {
  const current = { date, shift: previous.shift };
  const options = checkOutDates(date, "06:00", current, previous);
  assert.equal(options.workDate, previous.date);
  assert.equal(options.dates.length, 2);
  assert.equal(checkOutDates(date, "05:49", current, previous, date).workDate, date);
  assert.equal(checkOutDates(date, "18:00", current, previous, previous.date).workDate, date);
  assert.equal(checkOutDates(date, "05:49", {date, shift: {code:"A",startMinute:300,endMinute:660}}, previous).workDate, date);
});

test("details show the real exit date across year and leap-day boundaries", () => {
  assert.equal(punchDay("2026-12-31", 1), "2027-01-01");
  assert.equal(punchDay("2028-03-01", -1), "2028-02-29");
  assert.equal(punchDay("", 1), "");
});
