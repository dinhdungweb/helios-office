// PY-06 / PY-12. From apps/api, use an empty, migrated local database named helios_py12_qa_<number>:
// DATABASE_URL=… node -r ts-node/register/transpile-only test/py12-payroll-data.integration.cjs
require("reflect-metadata");
const assert = require("node:assert/strict");
const { Workbook } = require("exceljs");
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/helios_py12_qa_\d+$/);
const { PrismaService } = require("../src/common/prisma/prisma.service");
const { PayrollDatasetsController } = require("../src/modules/payroll/payroll-datasets.controller");
const { PayrollCycleCalculationService } = require("../src/modules/payroll/payroll-cycle-calculation.service");
const { PayrollCalculationRunsService } = require("../src/modules/payroll/payroll-calculation-runs.service");
const { PayrollCycleMutationsService } = require("../src/modules/payroll/payroll-cycle-mutations.service");
const { PayrollExportsController } = require("../src/modules/payroll/payroll-exports.controller");
const { PayrollProductsController } = require("../src/modules/payroll/payroll-products.controller");
const { PayrollProductTypesController } = require("../src/modules/payroll/payroll-product-types.controller");
const { PayrollReportsController } = require("../src/modules/payroll/payroll-reports.controller");
const { PayrollTaxController } = require("../src/modules/payroll/payroll-tax.controller");
const { PayrollTemplatesService } = require("../src/modules/payroll/payroll-templates.service");

const db = new PrismaService();
const pii = { encrypt: (value) => Buffer.from(value).toString("base64"), decrypt: (value) => Buffer.from(value, "base64").toString() };
const audit = { contextFields: () => ({}) };
const scopes = { resolve: async () => ({ level: "company" }), viaEmployee: () => ({}), employeeWhere: () => ({}) };
const user = { sub: "qa", claims: {}, roles: [], account: null };
const datasets = new PayrollDatasetsController(db, scopes, pii, audit);
const calculations = new PayrollCycleCalculationService(db, scopes, pii, audit, { refreshSource: async () => {} });
const templates = new PayrollTemplatesService(db, audit, scopes);
const products = new PayrollProductsController(db, scopes, audit, {});
const exportsHistory = new PayrollExportsController(db, scopes);

async function file(rows) {
  const book = new Workbook();
  book.addWorksheet("A").addRows(rows);
  return { originalname: "qa.xlsx", buffer: Buffer.from(await book.xlsx.writeBuffer()) };
}
const upload = { name: "Phụ cấp", keyword: "data_pc", firstRow: 2 };

async function main() {
  const department = await db.department.create({ data: { code: "QA-PY12", name: "Kho" } });
  const position = await db.jobPosition.create({ data: { code: "QA-PY12", name: "Nhân viên kho" } });
  const employee = await db.employee.create({ data: { code: "QA01", fullName: "QA Một", title: "Nhân viên kho", startDate: new Date("2026-01-01"),
    departmentId: department.id, positionId: position.id, relatives: { create: [
      { fullName: "Con 1", relation: "child", isDependent: true },
      { fullName: "Con 2", relation: "child", isDependent: true, dependentFrom: new Date("2026-12-31") },
      { fullName: "Hết hạn", relation: "mother", isDependent: true, dependentTo: new Date("2026-11-30") },
      { fullName: "Không phụ thuộc", relation: "spouse" }
    ] } } });
  const template = await templates.create(user, { code: "QA_PY12", name: "QA", columns: [
    { key: "GROSS", label: "Thu nhập", source: "import", aggregate: "sum" },
    { key: "NPT", label: "Số người phụ thuộc", source: "system", value: "NUMBER_DEPENDENT", aggregate: "last" },
    { key: "KPI", label: "Thưởng", source: "formula", aggregate: "sum",
      value: 'GET_DATA_VALUE("DATA_PC", "Thưởng KPI", DATA_FIELD("Mã nhân viên") = PERSONNEL_CODE && DATA_FIELD("Tháng") = 12)' },
    { key: "TAX", label: "Thuế TNCN", source: "formula", value: "SA_PIT(GROSS + KPI - 15500000 - NPT * 6200000)", aggregate: "sum" },
    { key: "NET", label: "Thực lĩnh", source: "formula", value: "GROSS + KPI - TAX", aggregate: "sum" }
  ] });
  const cycle = await db.payrollCycle.create({ data: { name: "QA 12/2026", periodStart: new Date("2026-12-01"), periodEnd: new Date("2026-12-31"),
    templateId: template.id, templateVersion: 1, members: { create: { employeeId: employee.id } } } });

  const input = { employeeId: employee.id, netKey: "NET", segments: [{ systemValues: {}, importedValues: { GROSS: "47400000" } }] };
  await assert.rejects(calculations.calculate(user, cycle.id, input), /Chưa import dữ liệu có từ khóa DATA_PC/);

  const header = ["Mã nhân viên", "Tháng", "Thưởng KPI"];
  await datasets.importTemplate(user, template.id, upload, await file([header, ["QA01", 11, 999], ["QA01", 12, 500000]]));
  await assert.rejects(datasets.importTemplate(user, template.id, upload, await file([header, ["QA01", 12, 1]])), /Chọn dữ liệu đó ở ô DATA/);
  const totals = async () => {
    const row = await db.payrollItem.findFirstOrThrow({ where: { payrollCycleId: cycle.id } });
    return { ...JSON.parse(pii.decrypt(row.calculationCipher)).totals, revision: row.updatedAt.toISOString() };
  };
  await calculations.calculate(user, cycle.id, input);
  const first = await totals();
  assert.deepEqual([first.NPT, first.KPI, first.TAX, first.NET], ["2", "500000", "1500000", "46400000"]);

  // A cycle dataset wins, and recalculation picks up the current dependents.
  await datasets.importCycle(user, cycle.id, upload, await file([header, ["QA01", 12, 0]]));
  await db.employeeRelative.updateMany({ where: { employeeId: employee.id, fullName: "Con 1" }, data: { isDependent: false } });
  await calculations.calculate(user, cycle.id, { employeeId: employee.id, expectedRevision: first.revision });
  const second = await totals();
  assert.deepEqual([second.NPT, second.KPI, second.TAX], ["1", "0", "2070000"]);

  const [saved] = await datasets.templateDatasets(user, template.id);
  await datasets.importTemplate(user, template.id, { ...upload, keyword: "DATA_PT", datasetId: saved.id }, await file([header, ["QA01", 12, 7]]));
  assert.deepEqual((await datasets.templateDatasets(user, template.id)).map(({ keyword, rows }) => [keyword, rows]), [["DATA_PT", [["QA01", "12", "7"]]]]);
  await assert.rejects(db.$executeRaw`UPDATE "PayrollDataset" SET "templateId" = ${template.id}, "cycleId" = ${cycle.id}`, /PayrollDataset_owner_check/);
  await db.payrollCycle.update({ where: { id: cycle.id }, data: { status: "locked" } });
  await assert.rejects(datasets.importCycle(user, cycle.id, upload, await file([header, ["QA01", 12, 1]])), /chưa chốt/);
  const logs = await db.auditLog.findMany({ where: { action: { endsWith: "dataset.import" } } });
  assert.equal(logs.length, 3);
  assert.ok(!JSON.stringify(logs).includes("500000"));

  // PY-12: "Thuế TNCN" reads locked payrolls that go to the summary payroll, by the 1Office keywords.
  const company = await db.department.create({ data: { code: "QA-TAX", name: "Công ty QA", permissionStructure: "company" } });
  const other = await db.department.create({ data: { code: "QA-TAX2", name: "Công ty QA 2", permissionStructure: "company", parentId: company.id } });
  await db.department.update({ where: { id: department.id }, data: { parentId: company.id } });
  await db.employee.update({ where: { id: employee.id }, data: { taxCode: pii.encrypt("8012345678"), taxCodeLast4: "5678" } });
  const taxCycle = (month, status, configuration) => db.payrollCycle.create({ data: { name: `Thuế ${month} ${status}`, status, configuration,
    periodStart: new Date(`${month}-01`), periodEnd: new Date(`${month}-28`), items: { create: { employeeId: employee.id, payload: {}, netAmount: 1,
      calculationCipher: pii.encrypt(JSON.stringify({ inputs: [], segments: [], totals: { TAXABLE_INCOME: "40000000", DEDUCT_INSURANCE: "1000000", PIT: "900000" } })) } } } });
  await taxCycle("2026-10", "locked");
  await taxCycle("2026-11", "draft");
  await taxCycle("2026-09", "locked", { linkSummary: false });
  // An older contract only stores the catalog code; the page shows the catalog name.
  await db.contract.create({ data: { employeeId: employee.id, type: "indefinite", status: "active", startDate: new Date("2026-10-01") } });
  let grants = [];
  const tax = new PayrollTaxController(db, { ...scopes, grantsFor: async () => grants }, { ...pii, mask: (value) => `••••${value}` }, audit);
  const viewer = { ...user, account: { id: undefined, employeeId: undefined } };
  const quarter = await tax.list(viewer, { view: "quarter", year: "2026", quarter: "4" });
  assert.equal(quarter.companyId, company.id);
  assert.equal(quarter.rows.length, 1);
  assert.equal(quarter.rows[0].contract, "Hợp đồng không xác định thời hạn");
  // October counts "Hết hạn" (until 30/11), December counts "Con 2" (from 31/12).
  const { taxCode, self, dependents, deduction, taxable, tax: withheld } = quarter.rows[0];
  assert.deepEqual([taxCode, self, dependents, deduction, taxable, withheld], ["••••5678", "31000000", "2", "44400000", "40000000", "900000"]);
  assert.equal((await tax.list(viewer, { view: "month", year: "2026", months: "9,11" })).rows.length, 0);
  assert.equal((await tax.list(viewer, { view: "year", year: "2026", company: other.id })).rows.length, 0);
  assert.equal((await tax.list(viewer, { view: "year", year: "2026", company: "", q: "qa mot" })).rows.length, 1);
  await assert.rejects(tax.list(viewer, { company: "missing" }), /Công ty không có/);
  assert.equal(await db.auditLog.count({ where: { action: "payroll_tax.view" } }), 0);
  grants = [{}];
  assert.equal((await tax.list(viewer, { view: "year", year: "2026" })).rows[0].taxCode, "8012345678");
  assert.equal(await db.auditLog.count({ where: { action: "payroll_tax.view" } }), 1);
  const open = async (sent) => {
    const parts = [];
    for await (const part of sent.getStream()) parts.push(part);
    const book = new Workbook();
    await book.xlsx.load(Buffer.concat(parts));
    return book.worksheets[0];
  };
  const sheet = await open(await tax.export(viewer, { view: "year", year: "2026" }));
  assert.deepEqual([sheet.getCell("I1").value, sheet.getCell("J1").value, sheet.getCell("J2").value, sheet.getCell("C3").value, sheet.getCell("I3").value],
    ["Tổng thu nhập chịu thuế", "Giảm trừ", "Số người phụ thuộc", "8012345678", 40000000]);

  // RP-08: payroll reports, for managers and for the people listed as viewers.
  let managerGrants = [{}], level = "company";
  const reports = new PayrollReportsController(db, { resolve: async () => ({ level }), grantsFor: async () => managerGrants,
    viaEmployee: () => level === "company" ? {} : { employeeId: "nobody" } }, pii, audit);
  const reader = { ...viewer, account: { id: undefined, employeeId: employee.id } };
  const manager = { ...viewer, account: { ...viewer.account, adminRole: "system_admin" } };
  assert.deepEqual((await reports.list(manager)).items.length, 8);
  const insured = await reports.detail(manager, "insurance", { year: "2026" });
  assert.equal(insured.heading, "Danh sách đóng bảo hiểm theo năm 2026");
  assert.deepEqual([insured.rows.length, insured.rows[0].cells.m10, insured.rows[0].cells.m9, insured.rows[0].cells.m11], [1, "1000000", "0", "0"]);
  const real = await reports.detail(manager, "real", { year: "2026", month: "10", departments: company.id, level: "1" });
  assert.deepEqual(real.rows.map(({ cells }) => [cells.department, cells.people, cells.tax]), [["A. Công ty QA", "1", "900000"], ["1. Công ty QA 2", "0", "0"], ["2. Kho", "1", "900000"]]);
  assert.equal((await reports.detail(manager, "received", { year: "2026", q: "không có ai" })).rows.length, 0);
  assert.equal((await reports.detail(manager, "received", { year: "2026", status: "WORKING" })).rows.length, 1);
  assert.equal((await reports.detail(manager, "received", { year: "2026", status: "LEAVE" })).rows.length, 0);
  assert.equal((await reports.detail(manager, "basic", { year: "2025" })).rows.length, 0);
  await assert.rejects(reports.detail(manager, "tax", {}), /Không tìm thấy báo cáo/);
  managerGrants = [];
  assert.deepEqual((await reports.list(reader)).items, []);
  await assert.rejects(reports.detail(reader, "real", {}), /chưa được cấp quyền/);
  await assert.rejects(reports.setViewers(reader, "real", { employeeIds: [employee.id] }), /quyền quản lý bảng lương/);
  await assert.rejects(reports.setViewers(manager, "real", { employeeIds: ["missing"] }), /không tồn tại/);
  await assert.rejects(reports.setViewers(manager, "tax", { employeeIds: [] }), /Không tìm thấy báo cáo/);
  assert.deepEqual(await reports.setViewers(manager, "real", { employeeIds: [employee.id, employee.id] }), { count: 1 });
  const shared = await reports.list(reader);
  assert.deepEqual([shared.canManage, shared.people, shared.items.map(({ key }) => key)], [false, [], ["real"]]);
  // "Quyền xem: Tất cả", also for a manager of a smaller scope.
  assert.equal((await reports.detail(reader, "real", { year: "2026", month: "10" })).rows[0].cells.people, "1");
  managerGrants = [{}]; level = "department";
  assert.equal((await reports.detail(reader, "real", { year: "2026", month: "10" })).rows[0].cells.people, "1");
  assert.equal((await reports.detail(reader, "insurance", { year: "2026" })).rows.length, 0);
  await assert.rejects(reports.setViewers(reader, "real", { employeeIds: [] }), /quyền quản lý bảng lương/);
  managerGrants = []; level = "company";
  await assert.rejects(reports.detail(reader, "insurance", {}), /chưa được cấp quyền/);
  const exported = await open(await reports.export(reader, "real", { year: "2026", month: "10" }));
  assert.deepEqual([exported.getCell("A1").value, exported.getCell("B1").value, exported.getCell("B2").value, exported.getCell("A3").value, exported.getCell("B3").value],
    ["Phòng ban", "Bình quân lương", "Số nhân sự", "A. Công ty QA", 1]);
  assert.deepEqual(await reports.setViewers(manager, "real", { employeeIds: [] }), { count: 0 });
  assert.deepEqual([await db.auditLog.count({ where: { action: "payroll_report.viewers.update" } }), await db.auditLog.count({ where: { action: "payroll_report.export" } })], [2, 1]);

  // The sample number of a new installation stays off the form.
  const formTaxCode = async (value) => {
    const payload = { identityInfo: [{ id: "tax-code", value }] };
    await db.adminSetting.upsert({ where: { key: "company-info" }, update: { payload },
      create: { key: "company-info", tier: "system", category: "QA", title: "QA", summary: "", owner: "QA", payload } });
    const form = await tax.form(viewer, { view: "year", year: "2026", q: "không có ai" });
    assert.match(form.getHeaders().disposition, /QTT-TNCN-CONG-TY-QA\.xlsx/);
    const page = await open(form);
    const cells = [];
    page.eachRow((line) => line.eachCell((cell) => { if (cell.master === cell) cells.push(cell.value); }));
    assert.equal(cells[cells.indexOf("[16]") + 2], 1);
    return cells[cells.indexOf("Mã số thuế:") + 1];
  };
  assert.equal(await formTaxCode("0312345678"), "0312345678");
  assert.notEqual(await formTaxCode("0109998887"), "0109998887");

  // PY-06: inactive templates come back, deleted ones leave the list but their cycles keep working.
  await db.payrollCycle.update({ where: { id: cycle.id }, data: { status: "draft" } });
  await templates.export(user, { templateIds: [template.id] });
  assert.deepEqual(await templates.setStatus(user, [template.id], false), { count: 1 });
  assert.deepEqual(await templates.setStatus(user, [template.id], false), { count: 0 });
  assert.ok((await templates.detail(template.id)).archivedAt);
  const { currentVersion, snapshot } = await templates.detail(template.id);
  const edit = { name: `${snapshot.name} sửa`, columns: snapshot.columns };
  const edited = await templates.update(user, template.id, { ...edit, expectedVersion: currentVersion });
  assert.equal(edited.currentVersion, currentVersion + 1);
  assert.ok(edited.archivedAt);
  await templates.update(user, template.id, { ...edit, expectedVersion: edited.currentVersion, active: true });
  assert.equal((await templates.detail(template.id)).archivedAt, null);
  await templates.setStatus(user, [template.id], false);
  await templates.setStatus(user, [template.id], true);
  assert.equal((await templates.detail(template.id)).archivedAt, null);
  assert.deepEqual((await templates.detail(template.id)).activity.slice(0, 2).map(({ type }) => type), ["activate", "archive"]);
  await templates.remove(user, [template.id]);
  assert.deepEqual(await templates.list(), []);
  await assert.rejects(templates.detail(template.id), /Không tìm thấy/);
  assert.ok((await templates.detail(template.id, 1)).deletedAt);
  await assert.rejects(templates.setStatus(user, [template.id], true), /không còn/);
  await calculations.calculate(user, cycle.id, { employeeId: employee.id, expectedRevision: second.revision });
  assert.equal((await totals()).NET, second.NET);

  // PY-06: next month's payroll reads December through SA_*, and dates and split rows work with it.
  const linked = await templates.create(user, { code: "QA_SA", name: "QA SA", columns: [
    { key: "MA", label: "Mã", source: "system", value: "PERSONNEL_CODE", aggregate: "last" },
    { key: "TONG", label: "Tổng", source: "formula", value: 'SA_SUM("QA_KEY", "-1", GROSS, PERSONNEL_CODE = "QA01")', aggregate: "last" },
    { key: "NET", label: "Thực lĩnh", source: "formula", value: 'SA_VALUE("qa_key", "-1", NET, ) + SA_COUNT("KHONG_CO", "0", NET) + SUB_SUM(TONG)', aggregate: "last" }
  ] });
  await db.payrollCycle.update({ where: { id: cycle.id }, data: { configurationKeyword: "QA_KEY" } });
  const january = await db.payrollCycle.create({ data: { name: "QA 01/2027", periodStart: new Date("2027-01-01"), periodEnd: new Date("2027-01-31"),
    templateId: linked.id, templateVersion: 1, members: { create: { employeeId: employee.id } } } });
  await calculations.calculate(user, january.id, { employeeId: employee.id, netKey: "NET", segments: [{ systemValues: {}, importedValues: {} }] });
  const saItem = await db.payrollItem.findFirstOrThrow({ where: { payrollCycleId: january.id } });
  assert.deepEqual(JSON.parse(pii.decrypt(saItem.calculationCipher)).totals, { MA: "QA01", TONG: "47400000", NET: String(47400000 + Number(second.NET)) });

  // PY-08: recalculating an employee nobody entered numbers for works like 1Office, and the payroll cannot be locked until it is fixed.
  const february = await db.payrollCycle.create({ data: { name: "QA 02/2027", periodStart: new Date("2027-02-01"), periodEnd: new Date("2027-02-28"),
    templateId: template.id, templateVersion: 1, calculationOutputs: { netKey: "NET", grossKey: null }, members: { create: { employeeId: employee.id } } } });
  const februaryRow = async () => {
    const row = await db.payrollItem.findFirstOrThrow({ where: { payrollCycleId: february.id } });
    return { ...JSON.parse(pii.decrypt(row.calculationCipher)), revision: row.updatedAt.toISOString() };
  };
  // The run an added person starts by themselves, with a queue that only remembers the job.
  const account = await db.userAccount.create({ data: { keycloakUserId: "qa-py08", email: "qa-py08@helios.test", displayName: "QA", accountStatus: "active", adminRole: "system_admin" } });
  const jobs = [];
  const runs = new PayrollCalculationRunsService(db, { ...scopes, grantsFor: async () => [] }, { add: async (...job) => jobs.push(job[2]) }, calculations, audit);
  await runs.calculateNew({ ...user, account: { ...account, employeeId: null, effectivePermissionKeys: [] } }, february.id);
  assert.equal(jobs.length, 1);
  await runs.run(jobs[0].runId);
  assert.deepEqual(await db.payrollCalculationRun.findUnique({ where: { id: jobs[0].runId }, select: { status: true, completed: true, total: true } }),
    { status: "completed", completed: 1, total: 1 });
  const blank = await februaryRow();
  assert.deepEqual([blank.totals.GROSS, blank.totals.NET, blank.problems.map(({ key }) => key)], ["0", "0", ["KPI", "TAX", "NET"]]);
  const cycles = new PayrollCycleMutationsService(db, scopes, audit, pii, {});
  await assert.rejects(cycles.changeLock(user, february.id, "locked"), /công thức lương bị lỗi/);
  await datasets.importCycle(user, february.id, upload, await file([header, ["QA01", 12, 0]]));
  await calculations.calculate(user, february.id, { ...input, save: true, expectedRevision: blank.revision });
  assert.equal((await februaryRow()).problems, undefined);

  // PY-22: bulk status, delete, history and export.
  const admin = { ...user, account: { id: null, displayName: "QA", adminRole: "system_admin" } };
  const [type] = await new PayrollProductTypesController(db, audit).create(admin, { names: ["QA loại"] });
  const input22 = { name: "QA sản phẩm", unit: "cái", active: true, rates: [{ typeId: type.id, weekday: "1000", weekend: "2000", holiday: "3000" }] };
  const made = [await products.create(user, { ...input22, code: "QA_SP1" }), await products.create(user, { ...input22, code: "QA_SP2" })].map(({ id }) => id);
  await products.export(user, { productIds: made });
  assert.deepEqual(await products.setStatus(user, { productIds: made, active: false }), { count: 2 });
  assert.deepEqual((await products.history(user, made[0])).map(({ type, active }) => [type, active])[0], ["status", false]);
  assert.deepEqual(await products.removeMany(user, { productIds: made }), { count: 2 });
  assert.deepEqual((await products.list(user)).items, []);
  await assert.rejects(products.setStatus(user, { productIds: made, active: true }), /không còn/);
  for (const [kind, rowCount] of [["products", 2], ["templates", 1]]) {
    const { total, items } = await exportsHistory.list(user, kind);
    assert.deepEqual([total, items[0].rowCount], [1, rowCount]);
  }
  console.log("PY-12 integration OK");
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
