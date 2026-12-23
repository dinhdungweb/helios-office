// Uses the guarded, disposable loopback database from HR-41. No production data.
const setup = require("./hr41-profile.integration.cjs");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { supplementMapping } = require("../../web/lib/personnel-supplement");
const { ImportedHistoryController } = require("../src/modules/employees/imported-history.controller");
const { DataScopeService } = require("../src/common/data-scope/data-scope.service");
const { AuditService } = require("../src/common/audit/audit.service");
const { EmployeeRecordsService } = require("../src/modules/employee-records/employee-records.service");
const { SalaryProfilesService } = require("../src/modules/salary-profiles/salary-profiles.service");
async function run({ db, handler, context, dep, pii, user, catalog }) {
  const scope = new DataScopeService(db),
    audit = new AuditService(db);
  const records = new EmployeeRecordsService(db, scope, audit, pii);
  const salary = new SalaryProfilesService(db, pii, scope, audit);
  const controller = new ImportedHistoryController(db, pii, records, salary, audit);
  const code = "QA43-" + randomUUID().slice(0, 8);
  const employee = await db.employee.create({
    data: {
      code,
      title: "QA",
      fullName: "QA hồ sơ",
      departmentId: dep.id,
      startDate: new Date("2020-01-01"),
      status: "active",
    },
  });
  const contract = await db.contract.create({
    data: {
      code,
      employeeId: employee.id,
      type: "indefinite",
      status: "active",
      startDate: new Date("2024-01-01"),
    },
  });
  const values = {
    code,
    fullName: employee.fullName,
    salutation: "Bà",
    permanentWardCode: "00123",
    permanentWardName: "Phường A",
    permanentProvince: "Tỉnh B",
    permanentFullAddress: "Địa chỉ thử",
    contractCode: code,
    contractName: "Hợp đồng QA",
    leftOn: "01/03/2021",
    returnedOn: "01/06/2021",
    resignationSubmittedOn: "01/02/2021",
    concurrentHistory:
      "Phòng ban kiêm nhiệm: QA\nVị trí: ABC\nChức vụ: XYZ\nQuyền nhân sự: Xem\nNgày bắt đầu: 01/02/2026",
    insuranceHistory:
      "Từ tháng: 01/2026\nLý do: Tăng mới\nMức đóng BH: 3,120,000Từ tháng: 2/2026\nLý do: Đi làm lại",
    allowanceHistory: "Từ ngày: 01/01/2026\nPhụ cấp Quản lý: 123456\nTừ ngày: 01/02/2026\nPhụ cấp Quản lý: 0",
  };
  const headers = Object.fromEntries(
    Object.keys(values).map((field, i) => [
      String.fromCharCode(65 + i),
      catalog.find((f) => f.key === field).label,
    ]),
  );
  const mapping = supplementMapping(headers, catalog);
  assert.equal(mapping.length, Object.keys(values).length);
  assert.equal(supplementMapping({ ...headers, XX: "Mã NS" }, catalog).length, 0);
  const ctx = await context(mapping);
  const mappingOptions = { mapping, fromRow: 2, toRow: null };
  await assert.rejects(
    handler.prepareOptions({ mode: "overwrite", supplementOnly: true }, user, mappingOptions),
  );
  ctx.options = await handler.prepareOptions({ mode: "warning", supplementOnly: true }, user, mappingOptions);
  const validate = async (extra = {}) => handler.validate([{ row: 2, values: { ...values, ...extra } }], ctx);
  assert.ok((await validate({ fullName: "" }))[0].errors);
  assert.ok((await validate({ fullName: "Sai" }))[0].errors);
  assert.ok((await validate({ code: "CODE-NOT-IN-DB" }))[0].errors);
  assert.equal((await validate({ contractName: "" }))[0].errors, undefined);
  assert.ok((await validate({ contractCode: "WRONG-CONTRACT" }))[0].errors);
  assert.ok((await validate({ contractCode: "" }))[0].errors);
  for (let i = 0; i < 2; i++) {
    const batch = await validate();
    assert.equal(batch[0].errors, undefined, JSON.stringify(batch[0].errors));
    const preview = await handler.previewRows(batch, ctx);
    assert(!JSON.stringify(preview).includes("123456"));
    if (i) assert.deepEqual(preview[0].data._changed, []);
    assert.deepEqual(await handler.commit(batch, ctx), { created: 0, updated: i ? 0 : 1 });
  }
  const saved = await db.employee.findUniqueOrThrow({ where: { id: employee.id } });
  assert.equal(saved.status, "active");
  assert.equal(saved.endDate, null);
  assert.equal(saved.profileData.permanentWardCode, "00123");
  assert.equal(saved.profileData.salutation, "Bà");
  assert(!JSON.stringify(saved.profileData).includes("123456"));
  assert.equal(
    (await db.contract.findUniqueOrThrow({ where: { id: contract.id } })).displayName,
    values.contractName,
  );
  const where = { employeeId: employee.id };
  assert.equal(await db.salaryProfile.count({ where }), 0);
  assert.equal(await db.payrollSecondaryAssignment.count({ where }), 0);
  const persisted = await db.employeeImportedHistory.findMany({ where });
  assert.equal(persisted.length, 4);
  assert(!JSON.stringify(persisted).includes("Phụ cấp Quản lý"));
  const rows = async (tab) => (await controller.list(user, employee.id, { tab })).flatMap((g) => g.rows);
  assert.equal((await rows("work")).length, 4);
  assert.equal((await rows("insurance")).length, 2);
  assert.equal((await rows("allowances"))[0].value, "0");
  const denied = new ImportedHistoryController(
    db,
    pii,
    records,
    { access: async () => ({ canView: false }) },
    audit,
  );
  await assert.rejects(denied.list(user, employee.id, { tab: "insurance" }), /Forbidden/);
  assert.ok(
    (await validate({ allowanceHistory: values.allowanceHistory.replace("123456", "98765") }))[0].errors,
  );
  console.log(
    "HR-43 OK. 7 groups, encrypted read, permission denial, duplicate import, conflicting change, no payroll or permission mutation.",
  );
}
setup()
  .then(async (env) => {
    try {
      await run(env);
    } finally {
      await env.db.$disconnect();
    }
  })
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
