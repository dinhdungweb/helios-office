import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseSalaryComponent } from "./salary-profiles.ts";

const components = [
  { id: "salary", status: "active", amount: 3200000 },
  { id: "allowance", status: "active", unit: "day", amount: 30000 },
  { id: "manual", status: "active", amount: null },
  { id: "zero", status: "active", amount: 0 },
  { id: "old", status: "archived", amount: 123 }
];
const empty = { componentId: "", amount: "" };

test("CT-17/18 chooses the configured VND amount, including zero, without applying unit multipliers", () => {
  const salary = chooseSalaryComponent(empty, "salary", components);
  assert.deepEqual(salary, { componentId: "salary", amount: "3200000" });
  assert.equal(chooseSalaryComponent(empty, "allowance", components).amount, "30000");
  assert.equal(chooseSalaryComponent(empty, "zero", components).amount, "0");
  assert.equal(chooseSalaryComponent(empty, "old", components).amount, "");
  assert.equal(chooseSalaryComponent(salary, "manual", components).amount, "");
});

test("CT-17/18 preserves agreed amounts on reselection and manual input when there is no default", () => {
  const negotiated = { componentId: "salary", amount: "4200000" };
  assert.deepEqual(chooseSalaryComponent(negotiated, "salary", components), negotiated);
  assert.equal(chooseSalaryComponent({ ...empty, amount: "4200000" }, "manual", components).amount, "4200000");
});
