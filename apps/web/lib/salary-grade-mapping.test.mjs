import assert from "node:assert/strict";
import { test } from "node:test";
import { gradeMappingError, initialGradeMapping } from "./salary-grade-mapping.ts";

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
