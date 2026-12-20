import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogEditTarget, catalogSelection } from "./contract-catalogs.ts";

const seeded = { id: "salcomp-hourly", system: true };
const custom = { id: "qa-1", system: false };
const other = { id: "qa-2" };

test("CT-18 excludes built-in salary methods from individual and bulk delete selections", () => {
  const state = catalogSelection([seeded, custom, other], [seeded.id, other.id, "not-visible"]);
  assert.equal(state.selectedIds.has(seeded.id), true);
  assert.deepEqual(state.removable, [other]);
  assert.equal(state.all, false);
  assert.equal(catalogSelection([seeded, custom], [custom.id]).all, false);
  const all = catalogSelection([seeded, custom], [seeded.id, custom.id]);
  assert.equal(all.all, true);
  assert.deepEqual(all.removable, [custom]);
  assert.deepEqual(catalogSelection([seeded], [seeded.id]).removable, []);
});

test("CT-17/18 removing an edited row never overwrites the original when a row is added", () => {
  const rows = [{ key: 0 }, { key: 1 }];
  assert.equal(catalogEditTarget(custom, false, rows), custom);
  assert.equal(catalogEditTarget(custom, false, rows.slice(1)), undefined);
  assert.equal(catalogEditTarget(custom, false, []), undefined);
  assert.equal(catalogEditTarget(custom, false, [{ key: 2 }]), undefined);
  assert.equal(catalogEditTarget(undefined, false, rows), undefined);
});

test("CT-18 duplicating a built-in salary method opens an independent editable draft", () => {
  assert.equal(catalogEditTarget(seeded, true, [{ key: 0 }]), undefined);
  assert.equal(catalogEditTarget(seeded, false, [{ key: 0 }]), seeded);
});
