import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
require("ts-node").register({ transpileOnly: true, skipProject: true, compilerOptions: { module: "CommonJS", moduleResolution: "node" } });
const { punchLine, requestHours } = require("./my-attendance-day.ts");
const time = "2026-12-29T07:24:52.000Z";

test("a machine punch reads as on 1Office, in Vietnam time", () => {
  assert.deepEqual(punchLine({ time, source: "machine", device: "VP", location: null }), { at: "14:24:52, 29/12/26", place: "Mã máy: VP — (máy)" });
});

test("a punch without a machine names its place, then its device, then only its source", () => {
  assert.equal(punchLine({ time, source: "app", device: "iPhone", location: "Kho" }).place, "Địa điểm: Kho — (app)");
  assert.equal(punchLine({ time, source: "web", device: "Chrome", location: null }).place, "Thiết bị: Chrome — (web)");
  assert.equal(punchLine({ time, source: "hand", device: null, location: null }).place, "(tay)");
});

test("request hours cover one or both sides", () => {
  assert.equal(requestHours([{ from: "08:00", to: "13:00" }]), "08:00 - 13:00");
  assert.equal(requestHours([{ from: null, to: "17:30" }]), "Ra 17:30");
  assert.equal(requestHours([]), "");
});
