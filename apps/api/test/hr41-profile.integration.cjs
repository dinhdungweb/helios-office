// Run with ts-node/register/transpile-only on a migrated disposable PostgreSQL.
require("reflect-metadata");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/helios_hr41_qa_\d+$/);
assert.equal(url.search, "?schema=public");
const { ConfigService } = require("@nestjs/config");
const mod = __dirname + "/../src/modules/";
function make(file, type, ...args) {
  return new (require(mod + file)[type])(...args);
}
async function setup() {
  const db = make("../common/prisma/prisma.service", "PrismaService");
  const scope = make("../common/data-scope/data-scope.service", "DataScopeService", db);
  const audit = make("../common/audit/audit.service", "AuditService", db);
  const pii = make("../common/pii/pii-cipher.service", "PiiCipherService", new ConfigService({ NODE_ENV: "test" }));
  pii.onModuleInit();
  const records = make("employee-records/employee-records.service", "EmployeeRecordsService", db, scope, audit, pii);
  const fields = make(
    "employee-fields/employee-fields.service",
    "EmployeeFieldsService",
    db,
    scope,
    records,
    pii,
    audit,
  );
  const salary = make("salary-profiles/salary-profiles.service", "SalaryProfilesService", db, pii, scope, audit);
  const contracts = make("contracts/contracts.service", "ContractsService", db, scope, audit, pii, salary);
  const loader = make("employee-records/profile-data-import.service", "ProfileDataImportService", pii, salary);
  const writer = make("employees/profile-import-writer", "ProfileImportWriter", pii, loader, salary, contracts);
  const handler = make(
    "employees/employee-mapped-import.handler",
    "EmployeeMappedImportHandler",
    db,
    {},
    scope,
    fields,
    pii,
    writer,
  );
  const account =
    (await db.userAccount.findFirst({ where: { adminRole: "system_admin" } })) ??
    (await db.userAccount.create({
      data: {
        keycloakUserId: randomUUID(),
        displayName: "QA Import",
        roles: [],
        adminRole: "system_admin",
        accountStatus: "active",
      },
    }));
  const user = { account: { ...account, employeeId: null, effectivePermissionKeys: [] }, sub: account.id, roles: [] };
  const catalog = await handler.mappingFieldsFor(user);
  const dep = await db.department.upsert({
    where: { code: "D41" },
    create: { code: "D41", name: "QA HR41" },
    update: {},
  });
  async function context(mapping) {
    return {
      accountId: account.id,
      employeeId: null,
      scope: await scope.resolve(user, handler.permissionKeys),
      jobId: randomUUID(),
      options: await handler.prepareOptions({ mode: "warning" }, user, { mapping, fromRow: 2, toRow: null }),
    };
  }
  return { handler, user, db, catalog, dep, context, pii };
}
module.exports = setup;
async function run({ handler, user, db, catalog, dep, context, pii }) {
  const tag = randomUUID().slice(0, 7);
  const { readPersonnelWorkbook, mappedWorkbook } = require("../../web/lib/personnel-import-workbook");
  const { Workbook } = require("exceljs");
  const workbook = new Workbook(),
    sheet = workbook.addWorksheet("QA");
  sheet.getCell("B1").value = "Mã NS";
  sheet.getCell("JK1").value = "Họ và tên";
  sheet.getCell("B2").value = "000123";
  sheet.getCell("JK2").value = "QA Wide";
  sheet.getCell("C2").value = "Không gửi";
  sheet.getCell("B3").value = "000456";
  const source = new File([await workbook.xlsx.writeBuffer()], "112-ban-ghi-QA.xlsx");
  const info = await readPersonnelWorkbook(source);
  assert.deepEqual([info.width, info.expected, info.records, info.last], [271, 112, 2, 3]);
  const slim = await mappedWorkbook(source, ["B", "JK"], 2, 2);
  const projected = await readPersonnelWorkbook(slim);
  assert.equal(projected.sheet.getCell("B2").value, "000123");
  assert.equal(projected.sheet.getCell("JK2").value, "QA Wide");
  assert.equal(projected.sheet.getCell("C2").value, null);
  assert.equal(projected.last, 2);
  assert.equal(catalog.filter((f) => !f.group && !f.key.startsWith("custom:")).length, 98);
  assert.equal(new Set(catalog.map((f) => f.group).filter(Boolean)).size, 8);
  const loan = await db.salaryComponent.upsert({
    where: { code: "basic" },
    create: { code: "basic", name: "QA Basic", kind: "salary" },
    update: {},
  });
  await db.contractType.upsert({ where: { code: "QA41" }, create: { code: "QA41", name: "QA 41" }, update: {} });
  const position = await db.jobPosition.create({ data: { code: "P-" + tag, name: "QA Job " + tag } });
  const grade = await db.salaryGrade.create({
    data: {
      code: "G-" + tag,
      codeKey: "g-" + tag,
      name: "QA Grade",
      kind: "fixed",
      createdById: user.account.id,
      positions: { create: { positionId: position.id } },
      levels: {
        create: {
          level: 1,
          months: 12,
          amount: pii.encryptAmount(7500000, { table: "SalaryGradeLevel", column: "amount" }),
        },
      },
    },
  });
  const code = "QA-" + tag;
  const values = {
    code,
    fullName: "QA Demo",
    department: dep.code,
    startDate: "01/01/2025",
    gender: "Nữ",
    birthDate: "29/02/2000",
    onboardingDate22: "01/02/2025",
    email: "qa@example.invalid",
    phone: "0123456789",
    identityNumber: "001234" + tag,
    identityIssuedDate: "01/04/2020",
    passportNumber: "P" + tag,
    taxCode: "000" + tag,
    "other:bank:accountNumber": "0000123",
    "other:bank:bankName": "QA Bank",
    "other:education:level": "Cao đẳng",
    "other:education:fromDate": "09/2020",
    "other:experience:company": "QA",
    "other:family:fullName": "QA Child",
    "other:family:relation": "Con",
    "other:family:isDependent": "Có",
    "other:party:joinPlace": "QA",
    "other:visa:number": "V" + tag,
    "other:work_permit:number": "W" + tag,
    "other:receive:item": "Ảnh cá nhân",
    "other:receive:date": "15/01/2025",
    position: position.code,
    salaryForm: "Lương theo ngạch",
    salaryAllowances: "Từ ngày: 01/01/2025\nLương\n-Hình thức: basic\n-Bậc: " + grade.code + "/1\n-Số tiền: 7500000",
    contractCode: "QA41-" + tag,
    contractType: "QA41",
    contractStart: "01/01/2025",
    contractEnd: "31/12/2025",
  };
  const keys = Object.keys(values);
  const ctx = await context(
    keys.map((field, i) => ({
      field,
      column: i < 26 ? String.fromCharCode(65 + i) : "A" + String.fromCharCode(39 + i),
    })),
  );
  const rows = await handler.validate([{ row: 2, values }], ctx);
  assert.equal(rows[0].errors, undefined, JSON.stringify(rows[0].errors));
  assert.ok(!JSON.stringify(rows).includes(values.identityNumber));
  const preview = await handler.previewRows(rows, ctx);
  assert.ok(!JSON.stringify(preview).includes(values.identityNumber));
  assert.equal(preview[0].data.gender, "Nữ");
  await db.userAccount.update({ where: { id: user.account.id }, data: { accountStatus: "pending_activation" } });
  await assert.rejects(handler.commit(rows, ctx), /hoạt động/);
  await db.userAccount.update({ where: { id: user.account.id }, data: { accountStatus: "active" } });
  assert.deepEqual(await handler.commit(rows, ctx), { created: 1, updated: 0 });
  const employee = await db.employee.findUniqueOrThrow({
    where: { code },
    include: {
      identityDocuments: true,
      relatives: true,
      qualifications: true,
      bankAccounts: true,
      experiences: true,
      contracts: true,
      salaryProfiles: { include: { lines: true } },
    },
  });
  const id = employee.id;
  assert.equal(employee.profileData.gender, "female");
  assert.equal(employee.profileData.birthDate, "2000-02-29");
  assert.equal(employee.profileData.onboardingItem22, true);
  assert.equal(employee.profileData.onboardingItem1, true);
  assert.equal(employee.identityDocuments.length, 4);
  assert.equal(employee.relatives[0].isDependent, true);
  assert.equal(employee.qualifications.length, 1);
  assert.equal(employee.experiences.length, 1);
  assert.ok(!JSON.stringify(employee).includes(values.identityNumber));
  assert.ok(!employee.bankAccounts[0].accountNumber.includes("0000123"));
  assert.equal(employee.contracts[0].code, values.contractCode);
  assert.equal(employee.salaryProfiles[0].lines[0].componentId, loan.id);
  assert.equal(employee.salaryProfiles[0].lines[0].gradeId, grade.id);
  assert.equal(employee.salaryProfiles[0].lines[0].gradeLevel, 1);
  assert.ok(!JSON.stringify(employee).includes("7500000"));
  const map = await context(
    ["code", "fullName", "gender", "identityNumber", "identityIssuedPlace"].map((field, i) => ({
      field,
      column: "ABCDE"[i],
    })),
  );
  const changed = {
    row: 2,
    values: {
      code,
      fullName: values.fullName,
      gender: "Nam",
      identityNumber: values.identityNumber,
      identityIssuedPlace: "QA",
    },
  };
  const update = await handler.validate([changed], map);
  assert.equal(update[0].errors, undefined);
  const [old] = await handler.previewRows(update, map);
  assert.equal(old.data._before.gender, "Nữ");
  assert.ok(!old.data._changed.includes("identityNumber"));
  await handler.commit(update, map);
  await assert.rejects(handler.commit(update, map), /thay đổi/);
  assert.equal((await db.employee.findUnique({ where: { id } })).profileData.email, values.email);
  assert.equal(
    (await db.employeeIdentityDocument.findFirst({ where: { employeeId: id, kind: "national_id" } })).issuedPlace,
    "QA",
  );
  const other = { ...changed.values, code: code + "2", department: dep.code, startDate: "01/01/2025" };
  const invalid = await handler.validate([{ row: 3, values: other }], map);
  assert.ok(invalid[0].errors[0].message.includes("giấy tờ"));
  const batch = await context(
    ["code", "fullName", "department", "startDate", "gender"].map((field, i) => ({ field, column: "ABCDE"[i] })),
  );
  const input = ["-first", "-last"].map((suffix, i) => ({
    row: i + 2,
    values: { code: code + suffix, fullName: "QA Demo", department: dep.code, startDate: "01/01/2025", gender: "Nữ" },
  }));
  const ready = await handler.validate(input, batch);
  assert.ok(ready.every((r) => !r.errors));
  await handler.commit([ready[1]], batch);
  await assert.rejects(handler.commit(ready, batch), /vừa được sử dụng/);
  assert.equal(await db.employee.count({ where: { code: code + "-first" } }), 0);
  const log = await db.auditLog.findMany({ where: { entityId: id } });
  assert.ok(log.length >= 2 && !JSON.stringify(log).includes(values.identityNumber));
  console.log(
    "HR-41 OK. 98 fields, eight groups, encrypted records, contract, salary, warning, update, scope and conflict checks.",
  );
}
if (require.main === module)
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
