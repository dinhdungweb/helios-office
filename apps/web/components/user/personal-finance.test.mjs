import { test } from "node:test";
import assert from "node:assert/strict";
import { personalFinance } from "./personal-finance.ts";
const period = {
  periodStart: "2026-11-01",
  periodEnd: "2026-11-30",
  status: "published",
  currency: "VND",
  net: "300",
};
test("only published net pay, once per covered month and calendar day", () => {
  const report = personalFinance([
    period,
    { ...period, net: "30" },
    { ...period, status: "draft" },
    { ...period, net: "60", currency: "USD" },
  ]);
  assert.deepEqual(report, { total: "330 VND · 60 USD", daily: "11 VND · 2 USD", monthly: "330 VND · 60 USD" });
});
test("no payslip is distinct from a published zero", () => {
  assert.equal(personalFinance([]).total, "--");
  assert.equal(personalFinance([{ ...period, net: "0" }]).total, "0 VND");
});
