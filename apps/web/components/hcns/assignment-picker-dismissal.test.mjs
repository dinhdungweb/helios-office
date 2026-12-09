import assert from "node:assert/strict";
import test from "node:test";
import { bindAssignmentPickerDismissal } from "./assignment-picker-dismissal.ts";

function fixture() {
  const node = (parent = null) => ({
    parent,
    contains(target) {
      for (let current = target; current; current = current.parent) {
        if (current === this) return true;
      }
      return false;
    },
  });
  const document = new EventTarget();
  const table = node();
  const anchor = node(table);
  const label = node(anchor);
  const checkbox = node(label);
  const otherField = node(table);
  let closed = 0;
  let restored = 0;
  const cleanup = bindAssignmentPickerDismissal(document, anchor, () => closed++, () => restored++);
  const dispatch = (type, target, key) => {
    const event = new Event(type, { cancelable: true });
    Object.defineProperties(event, { target: { value: target }, key: { value: key } });
    document.dispatchEvent(event);
    return event;
  };
  return { table, anchor, label, checkbox, otherField, dispatch, cleanup, closed: () => closed, restored: () => restored };
}

test("Safari label click can focus scrolling table before checkbox activation", () => {
  const f = fixture();
  f.dispatch("pointerdown", f.label);
  f.dispatch("focusin", f.table);
  assert.equal(f.closed(), 0);
  f.dispatch("focusin", f.checkbox);
  assert.equal(f.closed(), 0);
});

test("clicking a checkbox directly also permits ancestor focus", () => {
  const f = fixture();
  f.dispatch("pointerdown", f.checkbox);
  f.dispatch("focusin", f.table);
  assert.equal(f.closed(), 0);
});

test("an outside pointer closes immediately, even after internal clicks", () => {
  const f = fixture();
  f.dispatch("pointerdown", f.label);
  f.dispatch("pointerdown", f.otherField);
  assert.equal(f.closed(), 1);
});

test("real focus on another control still closes the picker", () => {
  const f = fixture();
  f.dispatch("pointerdown", f.label);
  f.dispatch("focusin", f.otherField);
  assert.equal(f.closed(), 1);
});

test("Tab navigation after a label click dismisses on outside focus", () => {
  const f = fixture();
  f.dispatch("pointerdown", f.label);
  f.dispatch("keydown", f.checkbox, "Tab");
  f.dispatch("focusin", f.table);
  assert.equal(f.closed(), 1);
});

test("Escape dismisses and restores focus; cleanup removes all listeners", () => {
  const f = fixture();
  const event = f.dispatch("keydown", f.checkbox, "Escape");
  assert.equal(event.defaultPrevented, true);
  assert.equal(f.closed(), 1);
  assert.equal(f.restored(), 1);
  f.cleanup();
  f.dispatch("pointerdown", f.otherField);
  f.dispatch("focusin", f.table);
  f.dispatch("keydown", f.checkbox, "Escape");
  assert.equal(f.closed(), 1);
  assert.equal(f.restored(), 1);
});
