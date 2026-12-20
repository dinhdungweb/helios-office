import assert from "node:assert/strict";
import { test } from "node:test";
import { gradeColumns, gradeMappingError, initialGradeMapping } from "./salary-grade-mapping.ts";

test("HR-04 imports the Trial A–N template, with A B D required", () => {
  const rows = initialGradeMapping();
  assert.equal(rows.map(r => r.column).join(""), "ABCDEFGHIJKLMN");
  const required = rows.filter(r => "ABD".includes(r.column));
  assert.equal(gradeMappingError(rows), "");
  assert.equal(gradeMappingError(required), "");
  for (const row of required) assert.match(gradeMappingError(rows.filter(r => r !== row)), /Thiếu/);
});
test("HR-04 rejects incomplete or repeated source columns and destination fields before serialization", () => {
  const rows = initialGradeMapping();
  assert.match(gradeMappingError([...rows, {key: 20, field: "", column: ""}]), /chọn đủ/);
  assert.match(gradeMappingError([{...rows[0],column:"N"},...rows.slice(1)]), /Cột N/);
  assert.match(gradeMappingError([{...rows[0],field:"name"},...rows.slice(1)]), /Tên ngạch/);
});

test("HR-04 keeps the Trial column picker contiguous from A through CB", () => {
  const list = gradeColumns.map(option => option.value);
  assert.equal(new Set(list).size, 80);
  assert.deepEqual([0,25,26,51,52,77,78,79].map(i => list[i]), ["A","Z","AA","AZ","BA","BZ","CA","CB"]);
});
