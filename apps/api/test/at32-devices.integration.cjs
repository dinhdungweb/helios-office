// Run after attendance-approval.integration.cjs on the same disposable local database.
require("reflect-metadata");
const assert = require("node:assert/strict");
const { Workbook } = require("exceljs");
const { PrismaService } = require("../src/common/prisma/prisma.service");
const { readSheet, writeWorkbook } = require("../src/common/import-export/spreadsheet");
const { DeviceTransferHandler } = require("../src/modules/attendance/device-transfer.handler");
const url = new URL(process.env.DATABASE_URL);
assert.match(url.protocol, /^postgres(ql)?:$/);
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/helios_at22_qa_\d+$/);
assert.ok([...url.searchParams].every(([key, value]) => key === "schema" && value === "public"));
const db = new PrismaService();

async function verifyDeviceBatch() {
  const handler = new DeviceTransferHandler(db, {});
  const { id: accountId } = await db.userAccount.findFirstOrThrow();
  const context = { accountId, employeeId: null, scope: { level: "company" } };
  const source = new Workbook();
  const sheet = source.addWorksheet("Sheet1");
  sheet.addRow(["Loại máy", "Tải từ ngày", "Mã máy", "Tên địa điểm", "Mã địa điểm", "Trạng thái"]);
  const codes = Array.from({ length: 501 }, (_, i) => "QA23AT32" + String(i + 1).padStart(3, "0"));
  for (const [index, code] of codes.entries()) {
    sheet.addRow(["Ronald Jack Device", "23/12/2026", code, "QA 2312 " + code, String(730000 + index), "Tạm dừng"]);
  }
  const binary = Buffer.from(await source.xlsx.writeBuffer());
  const parsed = await readSheet(binary, handler.columns);
  assert.deepEqual(parsed.missingColumns, []);
  assert.equal(parsed.rows.length, codes.length);
  const rows = await handler.validate(parsed.rows);
  assert.deepEqual(rows.flatMap(row => row.errors ?? []).slice(0, 2), []);
  const result = await handler.commit(rows, context);
  assert.equal(result.created, codes.length);
  const params = handler.parseParams({
    q: "QA23AT32", kind: "other", status: "inactive", group: "status", sort: "code", order: "desc",
    fields: ["code", "logs", "people", "place", "location", "allow"],
  });
  // Trial export 2392, using the UI's default order above the 500-ID cutoff.
  const defaults = handler.parseParams({
    q: "QA23AT32", kind: "all", sort: "created", order: "asc", fields: params.fields,
  });
  const trial = new Workbook();
  await trial.xlsx.load(await writeWorkbook(await handler.sheets(defaults, context)));
  const list = trial.worksheets[0];
  assert.equal(list.rowCount, codes.length + 1);
  assert.equal(list.columnCount, 6);
  assert.deepEqual(list.getRow(1).values.slice(1), [
    "Mã máy", "Số log", "Số nhân sự", "Tên địa điểm", "Mã địa điểm", "Cho phép",
  ]);
  for (const [i, code] of codes.entries()) {
    const name = "QA 2312 " + code;
    assert.deepEqual(list.getRow(i + 2).values.slice(1), [
      code, 0, 0, name, (730000 + i) + " - " + name, "Checkin/Checkout",
    ]);
  }
  const data = await handler.sheets(params, context);
  const exported = new Workbook();
  await exported.xlsx.load(await writeWorkbook(data));
  const actual = exported.worksheets[0];
  assert.equal(actual.rowCount, codes.length + 1);
  assert.deepEqual(actual.getColumn(1).values.slice(2), [...codes].reverse());
  assert.equal(actual.getCell("B502").value, 0);
  assert.equal(actual.getCell("E502").value, "730000 - QA 2312 " + codes[0]);
  assert.equal((await handler.validate(parsed.rows)).filter(r => r.errors?.length).length, codes.length);
  console.log("AT-32: 501 inactive devices, XLSX import, grouping, sorted export and duplicate checks OK");
}

verifyDeviceBatch().catch(e => {
  console.error(e);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
