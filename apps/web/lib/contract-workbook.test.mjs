import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { CONTRACT_XLSX_MIME, readContractWorkbook } from "./contract-workbook.ts";

const response = (bytes, status = 200, mime = CONTRACT_XLSX_MIME) =>
  new Response(bytes, { status, headers: { "Content-Type": mime } });

test("CT-15 preserves the worker's XLSX bytes and does not send authentication to storage", async (t) => {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("Hợp đồng").addRow(["fixed_term", "Hợp đồng xác định thời hạn"]);
  const data = await book.xlsx.writeBuffer();
  const url = "https://storage.example.test/contract.xlsx";
  const request = t.mock.method(globalThis, "fetch", async () => response(data));
  const bytes = await readContractWorkbook(url);
  assert.deepEqual(Buffer.from(bytes), data);
  const [requested, options] = request.mock.calls[0].arguments;
  assert.equal(requested, url);
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "omit");
  assert.equal(options.headers, undefined);
  assert.equal(options.cache, "no-store");
});

test("CT-15 rejects an expired link, HTML, empty body and interrupted workbook", async (t) => {
  const responses = [
    response("Forbidden", 403), response("<html>login</html>", 200, "text/html"),
    response(""), response(Buffer.from([80, 75, 3, 4, ...Array(64).fill(0)]))
  ];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  for (let i = responses.length; i > 0; i--) await assert.rejects(readContractWorkbook("https://storage.example.test/broken.xlsx"));
});

test("CT-15 distinguishes a restricted file inbox from the contract list and export history", async () => {
  const { contractProgressMode, contractPageAllowed } = await import("./contract-page-rules.ts");
  const basic = { adminRole: "user", effectivePermissionKeys: [] };
  assert.equal(contractProgressMode(null), "denied");
  assert.equal(contractProgressMode(basic), "empty");
  assert.equal(contractPageAllowed(basic), false);
  assert.equal(contractProgressMode({ ...basic, effectivePermissionKeys: ["permission.salary.view"] }), "empty");
  assert.equal(contractProgressMode({ ...basic, effectivePermissionKeys: ["permission.hrm-contracts.view"] }), "history");
  assert.equal(contractProgressMode({ ...basic, adminRole: "system_admin" }), "history");
});

test("CT-07 shows configured allowance units and masks only the current appendix period", async () => {
  const { appendixAmount, appendixMask } = await import("./appendix-pay.ts");
  assert.equal(appendixAmount(1276543), "1,276,543");
  assert.equal(appendixAmount(120000, "day"), "120,000 / Ngày");
  assert.equal(appendixAmount(0, "month"), "0 / Tháng");
  assert.equal(appendixAmount(120000, "year"), "120,000 / Năm");
  assert.equal(appendixAmount(120000, null), "120,000");
  const p = { appendixId: "a", names: ["Sales", "Meal"], allowanceNames: ["Meal"] };
  assert.equal(appendixMask(p, "Meal"), "****");
  assert.equal(appendixMask(p, "Sales"), "*****");
  assert.equal(appendixMask(p, "Other"), "--");
  assert.equal(appendixMask({ names: ["Meal"] }, "Meal"), "*****");
});
