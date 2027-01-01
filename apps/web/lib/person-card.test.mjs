import assert from "node:assert/strict";
import test from "node:test";
import { cardPosition, cardTone } from "./person-card.ts";

const view = { width: 1000, height: 600 };
const card = { width: 300, height: 280 };

test("the card opens under the picture", () => {
  assert.deepEqual(cardPosition({ left: 400, top: 100, bottom: 132, width: 32 }, card, view), { left: 266, top: 138 });
});
test("it opens above when there is no room below, and stays off the right edge", () => {
  assert.deepEqual(cardPosition({ left: 950, top: 500, bottom: 532, width: 32 }, card, view), { left: 692, top: 214 });
});
test("it never leaves a small window", () => {
  assert.deepEqual(cardPosition({ left: 0, top: 150, bottom: 182, width: 32 }, card, { width: 390, height: 300 }), { left: 8, top: 8 });
});
test("only somebody at work is green", () => {
  assert.equal(cardTone("WORKING"), "success");
  assert.equal(cardTone("STOP_WORKING"), "danger");
  assert.equal(cardTone("LEAVING"), "warning");
});
