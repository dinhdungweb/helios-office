import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogBase, catalogImportFields, catalogImportMessage, catalogResultFields, requiredCatalogFields } from "./contract-catalog-import.ts";
import { gradeMappingError, initialGradeMapping } from "./salary-grade-mapping.ts";
import {
  catalogDraft, catalogInputs, catalogPay, catalogTax, filterCatalog
} from "./contract-catalog-editor.ts";

const allowance = {
  kind: "allowance", code: "PC-01", name: "Phụ cấp đi đường",
  amount: 20000, taxable: false, unit: "day", status: "active"
};
const salary = { kind: "salary", code: "HT-01", name: "Lương sản phẩm", amount: null, status: "archived" };

test("CT-17 displays Trial money separators, unit, non-taxable and unset tax as distinct values", () => {
  assert.equal(catalogPay(allowance), "20,000 / Ngày");
  assert.equal(catalogPay({ ...allowance, amount: 0, unit: "month" }), "0 / Tháng");
  assert.equal(catalogPay({ ...allowance, amount: 1200000, unit: "year" }), "1,200,000 / Năm");
  assert.deepEqual([false, true, null].map(catalogTax), ["Không", "Có", "--"]);
  assert.equal(catalogPay({ ...allowance, unit: null }), "20,000");
});

test("CT-17 edit preserves optional choices and never posts generated codes", () => {
  const row = catalogDraft(0, allowance);
  assert.equal(row.taxable, false);
  assert.deepEqual(catalogInputs("allowance", [row]).inputs, [
    { name: allowance.name, amount: 20000, taxable: false, unit: "day" }
  ]);
  const cleared = { ...catalogDraft(1, allowance), amount: "0", unit: null, taxable: null };
  assert.deepEqual(catalogInputs("allowance", [cleared], true).inputs[0], {
    name: allowance.name, amount: 0, taxable: null, unit: null
  });
  const added = { name: allowance.name, amount: 0, taxable: false, unit: "month" };
  assert.deepEqual(catalogInputs("allowance", [cleared]).inputs[0], added);
  assert.deepEqual(catalogInputs("allowance", [row, cleared], true).inputs[1], added);
});

test("CT-17 validation names missing fields and rejects invalid VND in the entire batch", () => {
  const empty = catalogDraft(0);
  assert.deepEqual(catalogInputs("allowance", [empty]).errors, ["Tên phụ cấp chưa nhập", "Số tiền chưa nhập"]);
  const valid = catalogDraft(1, allowance);
  for (const amount of ["", "-1", "0.5", "1000000000000"]) {
    const rows = [valid, { ...catalogDraft(7, allowance), amount }];
    const result = catalogInputs("allowance", rows);
    assert.equal(result.inputs.length, 0);
    assert.match(result.errors[0], /^Dòng 2/);
    assert.ok(result.invalid[7].amount);
  }
});

test("CT-17/18 Nhân bản opens a blank create row for both catalogs", () => {
  for (const item of [allowance, { ...salary, amount: 9000 }]) {
    assert.deepEqual(catalogDraft(7, item, true), catalogDraft(7));
    assert.equal(catalogDraft(7, item).name, item.name);
  }
});

test("CT-18 editing retains code and null salary differs from zero", () => {
  const original = catalogDraft(0, salary);
  assert.equal(catalogPay(salary), "--");
  assert.equal(catalogPay({ ...salary, amount: 0 }), "0");
  const cloned = catalogDraft(1, salary, true);
  assert.equal(cloned.code, "");
  assert.equal(cloned.name, "");
  assert.deepEqual(catalogInputs("salary", [cloned]).errors, ["Mã hình thức lương chưa nhập", "Tên hình thức lương chưa nhập"]);
  const batch = catalogInputs("salary", [original, { ...cloned, code: " HT-02 ", name: " Lương mới ", amount: "0" }]);
  assert.deepEqual(batch.inputs, [
    { code: "HT-01", name: salary.name, amount: null },
    { code: "HT-02", name: "Lương mới", amount: 0 }
  ]);
  assert.deepEqual(catalogInputs("salary", [catalogDraft(3)]).errors,
    ["Mã hình thức lương chưa nhập", "Tên hình thức lương chưa nhập"]);
});

test("CT-17/18 search preserves API order, supports unaccented Vietnamese and visible salary codes", () => {
  const records = [allowance, salary];
  assert.deepEqual(filterCatalog(records, " "), records);
  assert.deepEqual(filterCatalog(records, " DI DUONG "), [allowance]);
  assert.deepEqual(filterCatalog(records, "LƯƠNG"), [salary]);
  assert.deepEqual(filterCatalog(records, "ht-01"), [salary]);
  assert.deepEqual(filterCatalog(records, "pc-01"), []);
});

test("CT-17/18 result columns follow the mapped values, including when out of template order", () => {
  assert.deepEqual(catalogResultFields("salary", ["name", "code"]), [
    ["name", "Tên hình thức lương"], ["code", "Mã hình thức lương"]
  ]);
  assert.deepEqual(catalogResultFields("allowance", ["name", "amount"]), [
    ["name", "Tên phụ cấp"], ["amount", "Số tiền"]
  ]);
  assert.deepEqual(catalogResultFields("allowance"), catalogImportFields.allowance);
});

test("CT-17/18 import notice reports the actual inserted count and does not claim failed rows", () => {
  assert.equal(catalogImportMessage({ imported: 1, failed: 0, skipped: 0 }), "Đã import thành công 1 bản ghi");
  assert.match(catalogImportMessage({ imported: 0, failed: 1, skipped: 2 }), /^Không.*1 lỗi, 2 bỏ qua/);
});

test("CT-17/18 mixed imports exclude rejected and skipped rows from the success count", () => {
  assert.equal(catalogImportMessage({ imported: 3, failed: 1, skipped: 0 }), "Đã import thành công 3 bản ghi (1 lỗi)");
  assert.equal(catalogImportMessage({ imported: 4, failed: 1, skipped: 2 }), "Đã import thành công 4 bản ghi (1 lỗi, 2 bỏ qua)");
});

test("CT-18 rejects salary codes the catalog cannot save", () => {
  for (const code of ["_.", "Mã", "-1", "X".repeat(51)]) {
    const result = catalogInputs("salary", [{ ...catalogDraft(0, salary), code }]);
    assert.ok(result.invalid[0].code);
    assert.equal(result.inputs.length, 0);
  }
});

test("CT-17/18 map Trial exports without the record ID or computed pay/unit column", () => {
  for (const [kind, columns] of [["allowance", "BCDEG"], ["salary", "BCDE"]]) {
    const fields = catalogImportFields[kind];
    const required = requiredCatalogFields[kind];
    const validate = rows => gradeMappingError(rows, fields, required);
    const rows = fields.map(([field], index) => ({ key: index, field, column: columns[index] }));
    assert.equal(validate(rows), "");
    assert.equal(validate(rows.filter(row => required.has(row.field))), "");
    assert.match(validate(rows.slice(1)), /Thiếu trường/);
    assert.match(validate([...rows, { ...rows[0], column: "F" }]), /Trường.*hai lần/);
    assert.match(validate([rows[0], { ...rows[1], column: "B" }]), /Cột B.*hai lần/);
    assert.ok(validate([{ key: 0, field: "", column: "" }]));
    assert.ok(validate([{ key: 0, field: "grade", column: "A" }]));
  }
  assert.equal(catalogBase("allowance"), "/admin/settings/allowance-types");
  assert.equal(catalogBase("salary"), "/admin/settings/salary-methods");
  assert.equal(gradeMappingError(initialGradeMapping()), "");
  assert.equal(initialGradeMapping().length, 14);
});
