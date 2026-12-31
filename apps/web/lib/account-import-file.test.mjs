import assert from "node:assert/strict";
import { test } from "node:test";
import { isStrongPassword, readAccountRows } from "./account-import-file.ts";

const sheet = (...rows) => ({ rowCount: rows.length, getRow: (row) => ({ getCell: (column) => ({ text: rows[row - 1][column] ?? "" }) }) });
const mapping = [{ field: "username", column: "A" }, { field: "employee", column: "B" }];

test("reads the mapped columns, keeps half-filled rows and skips empty ones", () => {
  const file = sheet({ A: "Tên" }, { A: " qa.mot ", B: "QA_1" }, {}, { B: "QA_2" }, { A: "qa.ba", B: "QA_3" });
  assert.deepEqual(readAccountRows(file, mapping, "2", ""), [
    { username: "qa.mot", employee: "QA_1" }, { username: "", employee: "QA_2" }, { username: "qa.ba", employee: "QA_3" }
  ]);
  assert.equal(readAccountRows(file, mapping, "2", "4").length, 2);
});

test("refuses a missing or repeated column, an empty range and a file that is too long", () => {
  const file = sheet({ A: "a", B: "b" });
  assert.throws(() => readAccountRows(file, [mapping[0], { field: "", column: "B" }], "1", ""), /Chọn cột/);
  assert.throws(() => readAccountRows(file, [mapping[0], { field: "employee", column: "A" }], "1", ""), /Chọn cột/);
  assert.throws(() => readAccountRows(file, mapping, "2", ""), /dòng dữ liệu/);
  assert.throws(() => readAccountRows(sheet(...Array(501).fill({ A: "a", B: "b" })), mapping, "1", ""), /tối đa 500/);
});

test("follows 1Office's password rule", () => {
  assert.deepEqual(["Abcdef12", "abcdef1!", "abcdefgh1", "Ab1!"].map(isStrongPassword), [true, true, false, false]);
});
