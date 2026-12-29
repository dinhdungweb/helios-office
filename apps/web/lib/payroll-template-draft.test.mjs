import assert from "node:assert/strict";
import test from "node:test";
import { chooseDepartments, choosePositions, departmentTree, emptyColumn, savedColumns, savedDefaults, templateDraft, validateTemplateDraft } from "./payroll-template-draft.ts";
import { payrollSystemInputs } from "./payroll-template.ts";

test("PY-03 a new form reports every missing field with 1Office's wording", () => {
  assert.deepEqual(validateTemplateDraft({ code: "BL_1", codeRequired: true, name: " ", configuration: templateDraft(), columns: [emptyColumn(1)] }), {
    name: "Tên bảng lương chưa nhập", keyword: "Từ khoá đại diện bảng lương bắt buộc phải nhập",
    departments: "Vui lòng cập nhật phòng ban áp dụng", positions: "Vui lòng cập nhật vị trí áp dụng",
    "1:source": "Giá trị cột chưa nhập", "1:label": "Tiêu đề cột chưa nhập", "1:key": "Từ khóa cột chưa nhập"
  });
});

test("PY-03 the manual source needs no departments or positions", () => {
  const configuration = { ...templateDraft(), keyword: "QA", source: "manual" };
  assert.deepEqual(validateTemplateDraft({ code: "", codeRequired: false, name: "QA", configuration, columns: [] }), {});
});

test("PY-03 saving turns empty choices into stored defaults and reopening keeps every position", () => {
  const saved = savedDefaults({ ...templateDraft(), positionIds: ["all"], showPayslip: undefined, viewerRules: [{ subjects: [], scope: "" }] });
  assert.deepEqual([saved.positionIds, saved.attendanceTemplateId, saved.showPayslip, saved.viewerRules], [[], null, false, []]);
  assert.equal("attendance" in saved, false);
  assert.deepEqual([templateDraft(saved).positionIds, templateDraft(saved).attendance], [["all"], "company"]);
  assert.deepEqual(savedColumns([{ ...emptyColumn(1), source: "formula" }])[0].summaryAggregate, "sum");
});

test("PY-03 departments form a tree and a parent brings the ones under it", () => {
  const tree = departmentTree([{ id: "c", name: "C", parentId: "a" }, { id: "a", name: "A", parentId: null }, { id: "b", name: "B", parentId: "hidden" },
    { id: "d", name: "D", parentId: "c" }, { id: "x", name: "X", parentId: "y" }, { id: "y", name: "Y", parentId: "x" }]);
  assert.deepEqual(tree.map(({ id, depth }) => `${id}${depth}`), ["a0", "c1", "d2", "b0", "x0", "y0"]);
  assert.deepEqual(chooseDepartments(tree, [], ["a"]), ["a", "c", "d"]);
  assert.deepEqual(chooseDepartments(tree, ["a", "c", "d"], ["a", "d"]), ["a"]);
});

test("PY-03 Tất cả and single positions exclude each other", () => {
  assert.deepEqual(choosePositions(["p"], ["p", "all"]), ["all"]);
  assert.deepEqual(choosePositions(["all"], ["all", "p"]), ["p"]);
});

test("PY-06 asks for the system values that formulas read without a column", () => {
  assert.deepEqual(payrollSystemInputs([{ key: "A", source: "formula", value: 'salary_type_cb + "WORKDAY_ON" + CAL_WORKDAY' }, { key: "CAL_WORKDAY", source: "import" },
    { key: "B", source: "system", value: "NUMBER_WORKDAY" }]), ["NUMBER_WORKDAY", "SALARY_TYPE_CB"]);
});
