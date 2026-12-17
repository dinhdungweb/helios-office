import { test } from "node:test";
import assert from "node:assert/strict";
import { initialShiftMapping, shiftHeaderConflict } from "./shift-import-mapping.ts";

const labels = ["Mã ca", "Tên ca", "Giờ vào", "Giờ ra", "Giờ nghỉ", "Kết thúc nghỉ",
  "Check in trước", "Check out sau", "Tổng giờ", "Tổng công", "Trạng thái"];

test("AT-38 starts with Trial A–I and keeps the last custom field order", () => {
  const defaults = initialShiftMapping(labels);
  assert.equal(defaults.map(m => m.column).join(""), "ABCDEFGHI");
  assert.deepEqual(defaults.map(m => m.field), ["Mã ca", "Tên ca", "Giờ vào", "Giờ ra",
    "Tổng công", "Trạng thái", "Giờ nghỉ", "Kết thúc nghỉ", "Tổng giờ"]);
  const saved = {fields:[9,1,0], columns:["AA","C","D"]};
  assert.deepEqual(initialShiftMapping(labels, saved).map(m => m.column + m.field), ["AATổng công","CTên ca","DMã ca"]);
  for (const fields of [[0,1], [0,1,99], [0,0,1]]) {
    assert.deepEqual(initialShiftMapping(labels, {...saved,fields}), defaults);
  }
});

test("AT-38 distinguishes break start from work units and accepts user-defined headers", () => {
  const mapping = initialShiftMapping(labels);
  const headers = Object.fromEntries(mapping.map(({column, field}) => [column, field]));
  const check = () => shiftHeaderConflict(labels, mapping, key => headers[key]);
  assert.equal(check(), undefined);
  headers.A = "Mã của công ty";
  headers.E = " TỔNG CÔNG *";
  assert.equal(check(), undefined);
  headers.E = "Giờ nghỉ";
  assert.deepEqual(check(), {column:"E",field:"Tổng công"});
  assert.equal(shiftHeaderConflict(labels, [{field:"Giờ nghỉ",column:"E"}], key => headers[key]), undefined);
});
