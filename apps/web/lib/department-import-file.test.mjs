import assert from "node:assert/strict";
import { test } from "node:test";
import { readDepartmentRows } from "./department-import-file.ts";

const labels = ["Mã", "Tiêu đề", "Cấu trúc quyền"];
const sheet = (...lines) => ({ rowCount: lines.length, getRow: (row) => ({ getCell: (column) => ({ text: lines[row - 1]?.["ABC".indexOf(column)] ?? "" }) }) });
const mapping = [{ field: "Tiêu đề", column: "A" }, { field: "Cấu trúc quyền", column: "C" }];

test("reads the mapped columns and skips empty rows", () => {
  const file = sheet(["Tên", "x", "Quyền"], [" Kho ", "bỏ", "Phòng ban"], ["", "bỏ", ""], ["Xưởng", "", ""]);
  assert.deepEqual(readDepartmentRows(file, labels, mapping, "2", ""), { fields: [1, 2], columns: ["A", "C"], rows: [{ cells: ["Kho", "Phòng ban"] }, { cells: ["Xưởng", ""] }] });
  assert.equal(readDepartmentRows(file, labels, mapping, "2", "2").rows.length, 1);
});

test("refuses a mapping 1Office refuses and files it cannot take", () => {
  const file = sheet(["a", "b", "c"]);
  assert.throws(() => readDepartmentRows(file, labels, [mapping[0]], "1", ""), /Cấu trúc quyền/);
  assert.throws(() => readDepartmentRows(file, labels, [mapping[1], { field: "Mã", column: "C" }], "1", ""), /trùng/);
  assert.throws(() => readDepartmentRows(file, labels, [...mapping, { field: "", column: "" }], "1", ""), /đủ/);
  assert.throws(() => readDepartmentRows(file, labels, mapping, "2", ""), /dòng dữ liệu/);
  assert.throws(() => readDepartmentRows(sheet(...Array(101).fill(["a", "", "c"])), labels, mapping, "1", ""), /100/);
});
