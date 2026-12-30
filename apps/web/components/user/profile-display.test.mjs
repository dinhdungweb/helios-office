import test from "node:test";
import assert from "node:assert/strict";
import { readArrangement, moveSlot, defaultCards, defaultActions } from "./profile-display.ts";
test("Three admin columns keep all known cards exactly once", () => {
  const cleaned = readArrangement("layout", {
    groups: [["work", "bad", "work"], ["info"], ["__proto__"], ["info"]],
    hidden: ["info", "work", "no", "work"],
  });
  assert.equal(cleaned.groups.length, 3);
  assert.deepEqual(cleaned.groups.flat().sort(), defaultCards.flat().sort());
  assert.deepEqual(cleaned.hidden, ["work"]);
  assert.ok(cleaned.groups[1].includes("info"));
});
test("Moving before a card, to another column and to end keeps originals untouched", () => {
  const a = readArrangement("layout");
  const b = moveSlot(a, "work", 1, "receipt");
  assert.equal(b.groups[1][1], "work");
  assert.deepEqual(a.groups, defaultCards);
  assert.equal(moveSlot(b, "work", 2).groups[2].at(-1), "work");
  assert.equal(moveSlot(b, "extra", 0), b);
  assert.equal(moveSlot(b, "work", 8), b);
  assert.equal(moveSlot(b, "work", 0, "work"), b);
});
test("A saved toolbar cannot inject tasks or drop new actions", () => {
  const a = readArrangement("actions", { groups: [["sign", "a", "lock", "sign"], null], hidden: ["lock"] });
  assert.deepEqual(a.groups.flat().sort(), defaultActions.flat().sort());
  assert.deepEqual(a.hidden, ["lock"]);
  assert.deepEqual(readArrangement("actions", null).groups, defaultActions);
  assert.deepEqual(readArrangement("actions", a), a);
});
