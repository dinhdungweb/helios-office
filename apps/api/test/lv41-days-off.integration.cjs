// Run once after attendance-approval.integration.cjs on the same disposable local database.
require("reflect-metadata");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const url = new URL(process.env.DATABASE_URL);
assert.match(url.protocol, /^postgres(ql)?:$/);
assert.ok([...url.searchParams].every(([key, value]) => key === "schema" && value === "public"));
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/helios_at22_qa_\d+$/);
const mod = __dirname + "/../src/modules/";
function service(file, name, ...args) {
  return new (require(mod + file)[name])(...args);
}
const p = service("../common/prisma/prisma.service", "PrismaService");
const scope = { resolve: async () => ({ level: "company" }), employeeWhere: () => ({}) };
const audit = { contextFields: () => ({}) };
const user = {
  sub: "qa",
  roles: [],
  account: {
    adminRole: "system_admin",
    id: "qa",
    displayName: "QA Admin",
    effectivePermissionKeys: [],
    employeeId: null,
    accountStatus: "active",
    email: "qa@example.invalid",
  },
};
const ledger = service("leave/leave-balances.service", "LeaveBalancesService", p, audit, scope);
const report = service("leave/compensation-reports", "CompensationReports", p, scope, ledger, audit);
const hol = service(
  "shifts/holidays.service",
  "HolidaysService",
  p,
  audit,
  { holidaysChanged: async () => {} },
  scope,
);

async function run() {
  const { id, code } = await p.employee.findUniqueOrThrow({ where: { code: "QA22B" } });
  const query = { year: 2026, employeeId: id };
  const change = (action, date, hours) => ({ action, date, employeeIds: [id], hours, operationId: randomUUID() });
  const start = await report.list(user, query);
  console.log("start", start.configured, start.items[0]?.actual);
  const input = change("add", "2026-11-10", 2.5);
  assert.equal((await report.change(user, input)).changed, 1);
  assert.equal((await report.change(user, input)).changed, 0);
  await report.change(user, change("add", "2026-12-02", 1.25));
  await report.change(user, change("use", "2026-12-04", 0.75));
  const after = await report.list(user, query);
  console.log("monthly", after.months.slice(0, 2));
  assert.equal(after.items[0].actual, 3);
  assert.equal(after.months[0].opening, 2.5);
  assert.equal(after.months[0].added, 1.25);
  assert.equal(after.months[0].used, 0.75);
  await report.change(user, change("close", "2026-12-01"));
  await assert.rejects(report.change(user, change("add", "2026-12-02", 2)), /chốt/);
  await report.change(user, change("add", "2026-11-25", 1));
  assert.equal((await report.list(user, query)).months[0].actual, 3);
  await report.change(user, change("reopen", "2026-12-01"));
  assert.equal((await report.list(user, query)).months[0].actual, 4);
  const up = {
    file: "qa.xlsx",
    year: 2026,
    opening: true,
    operationId: randomUUID(),
    rows: [{ date: "2026-12-01", code, hours: 2.5, note: "  Tồn đã đối chiếu  " }],
  };
  await report.importRows(user, up);
  const imported = await p.leaveBalanceTransaction.findFirstOrThrow({
    where: { sourceKey: "compensation-import:" + up.operationId + ":2026-12-01", balance: { employeeId: id } },
  });
  assert.equal(imported.reason, "Tồn đã đối chiếu");
  assert.equal((await report.importRows(user, up)).changed, 0);
  assert.equal((await report.list(user, query)).items[0].actual, 3);
  const updated = await report.list(user, query);
  assert.equal(updated.months[0].opening, 2.5);
  assert.equal(updated.months[0].added, 1.25);
  assert.equal(updated.months[0].actual, 3);
  assert.equal((await report.imports(user)).length, 1);
  const restricted = service(
    "leave/compensation-reports",
    "CompensationReports",
    p,
    { resolve: async () => ({ level: "department" }), employeeWhere: () => ({ id: "none" }) },
    ledger,
    audit,
  );
  await assert.rejects(restricted.change(user, change("close", "2026-12-01")), /toàn công ty/);
  await assert.rejects(restricted.change(user, change("add", "2026-12-01", 1)), /phạm vi/);
  await assert.rejects(restricted.importRows(user, up), /toàn công ty/);
  const r = { date: "2028-02-29", repeatUntil: 2032, name: "Nghỉ thử QA" };
  assert.equal((await hol.createBatch({ rows: [r] })).length, 2);
  await assert.rejects(hol.createBatch({ rows: [{ name: "Ngày trùng", date: "2028-03-01" }, r] }), /đã có/);
  assert.ok(!(await hol.listWithCreators(user, true)).rows.some((r) => r.date === "2028-03-01"));
  const position = await p.jobPosition.create({ data: { name: "Test LV41", code: "LV41" } });
  const e = await p.employee.update({ where: { id }, data: { positionId: position.id } });
  const other = await p.employee.findUniqueOrThrow({ where: { code: "QA22E" } });
  const date = "2026-11-12";
  const [day] = await hol.createBatch({
    rows: [{ name: "QA LV41", date, departmentIds: [e.departmentId], positionIds: [position.id] }],
  });
  const { resolveDay } = require(mod + "attendance-requests/request-day");
  const leave = service("leave/leave-schedule.service", "LeaveScheduleService");
  assert.equal((await resolveDay(p, id, date)).holiday?.name, day.name);
  assert.equal((await resolveDay(p, other.id, date)).holiday, null);
  assert.equal((await leave.load(p, id, date, date)).freeReason(date), "holiday");
  assert.notEqual((await leave.load(p, other.id, date, date)).freeReason(date), "holiday");
  const calc = service("attendance/attendance-calculation.service", "AttendanceCalculationService", p);
  await calc.recalculate({ from: date, to: date, employeeIds: [id, other.id], source: "recalculation" });
  const result = await p.attendanceDay.findMany({ where: { workDate: new Date(date) } });
  assert.equal(result.find((row) => row.employeeId === id)?.holidayType, "holiday");
  assert.equal(result.find((row) => row.employeeId === other.id)?.holidayType ?? null, null);
  console.log("LV-41: batch, lock, replay, opening, scope and attendance OK");
}
async function verifyPolicies() {
  const employee = await p.employee.findUniqueOrThrow({ where: { code: "QA22B" } });
  const actor = { ...user, account: { ...user.account, id: (await p.userAccount.findFirstOrThrow()).id } };
  const { settings } = await report.settings(actor);
  const rule = {
    ...settings.rules[0],
    departmentIds: [employee.departmentId],
    ratio: 1.5,
    expiry: "month",
    advance: true,
    maxHours: 2,
  };
  const config = { ...settings, rules: [rule], automatic: true, delay: 5, minimum: "branch" };
  const id = employee.id;
  const input = (action, date, hours) => ({ action, date, hours, employeeIds: [id], operationId: randomUUID() });
  const row = { name: "QA Group", date: "2036-02-29", annual: true };
  const group = await hol.createBatch({ rows: [row, { ...row, departmentIds: [employee.departmentId] }] });
  assert.equal(group.length, 2);
  assert.ok(group[0].groupId && group[0].groupId === group[1].groupId);
  assert.equal((await hol.findByYear(2040)).filter((r) => r.groupId === group[0].groupId).length, 2);
  assert.equal((await hol.findByYear(2039)).filter((r) => r.groupId === group[0].groupId).length, 0);
  const updated = await hol.createBatch(
    { rows: [{ ...row, annual: false, startMinute: 480, endMinute: 540, type: "company_off" }] },
    undefined,
    group[0].id,
  );
  assert.equal(updated[0].groupId, group[0].groupId);
  assert.equal(updated[0].endMinute, 540);
  await hol.createBatch({ rows: [] }, undefined, updated[0].id);
  assert.equal(await p.holiday.count({ where: { groupId: group[0].groupId } }), 0);
  await assert.rejects(
    report.saveSettings({ ...actor, account: { ...actor.account, adminRole: "employee" } }, config),
    /quản trị/,
  );
  await report.saveSettings(actor, config);
  assert.equal((await report.settings(actor)).settings.rules[0].ratio, 1.5);
  const credit = await service(
    "attendance-requests/overtime-compensation.service",
    "OvertimeCompensationService",
    ledger,
  ).prepare(p, [{ date: "2026-11-20", minutes: 120 }], id);
  assert.equal(credit.credits[0].units, Math.floor(18000 / config.minutesPerDay) / 100);
  const limited = service(
    "leave/compensation-reports",
    "CompensationReports",
    p,
    {
      resolve: async () => ({ level: "department", employeeIds: [id], departmentIds: [] }),
      employeeWhere: () => ({ id }),
    },
    ledger,
    audit,
  );
  await assert.rejects(limited.change(actor, input("close", "2026-11-01")), /quyền/);
  await report.saveSettings(actor, { ...config, minimum: "department" });
  const manager = {
    ...actor,
    account: { ...actor.account, adminRole: null, effectivePermissionKeys: ["permission.leave.manage"] },
  };
  const scoped = await limited.list(manager, { year: 2026, month: 11 });
  assert.equal(scoped.canClose, true);
  assert.equal(scoped.canImport, false);
  await limited.change(manager, input("close", "2026-11-01"));
  await limited.change(manager, input("reopen", "2026-11-01"));
  const data = await report.list(actor, { year: 2026, month: 12, employeeId: id });
  assert.equal(data.items[0].advance, 2);
  assert.equal(data.items[0].actual, 3);
  await report.change(actor, input("add", "2026-11-10", 1));
  await report.saveSettings(actor, { ...config, rules: [{ ...rule, expiry: "never" }] });
  const frozen = await report.list(actor, { year: 2026, month: 12, employeeId: id });
  assert.equal(frozen.items[0].expired, 1);
  const creditRow = frozen.history.find(r => r.date === "2026-11-10" && r.minutes === 60);
  assert.equal(creditRow.expires, "2026-11-30");
  assert.ok(creditRow.createdAt instanceof Date);
  assert.ok(!("actorId" in creditRow));
  assert.ok(!frozen.history.some(r => r.field === "expired" || r.field === "carriedOver"));
  assert.equal(frozen.history.find(r => r.field === "used").expires, null);
  assert.equal(frozen.items[0].actual, 3);
  await report.saveSettings(actor, { ...config, minimum: "department" });
  await assert.rejects(report.change(actor, input("use", "2026-12-15", 80)), /hạn mức/);
  await assert.rejects(
    report.importRows(actor, {
      year: 2026,
      operationId: randomUUID(),
      file: "negative.xlsx",
      opening: false,
      rows: [{ code: employee.code, date: "2026-12-02", hours: -80 }],
    }),
    /hạn mức/,
  );
  await report.saveSettings(actor, { ...config, automatic: false });
  assert.equal(await report.autoClose("2026-12-05"), 0);
  await report.saveSettings(actor, { ...config, minimum: "department" });
  await verifyCloseClock(actor, id, config.leaveTypeId);
  assert.equal(await report.autoClose("2026-12-05"), 0);
  await assert.rejects(report.change(actor, input("add", "2026-11-03", 1)), /chốt/);
  await report.change(actor, input("reopen", "2026-11-01"));
  assert.equal(await report.autoClose("2026-12-06"), 0);
  assert.equal((await report.list(actor, { year: 2026, month: 11, employeeId: id })).items[0].closed, false);
  console.log("LV-41: calendar groups, policies, ratio, limits, automatic close and manual reopen OK");
}

// Start only the Nest leave scheduler. Use the real close service and database,
// with unrelated annual leave jobs stubbed out and no other worker consumers.
async function verifyCloseClock(actor, id, leaveTypeId) {
  const { mock } = require("node:test");
  const { Test } = require("@nestjs/testing");
  const { LeaveAccrualScheduler } = require(mod + "../worker/leave-accrual.scheduler");
  const { LeavePolicyAccrualService } = require(mod + "leave/leave-policy-accrual.service");
  const { LeaveReportService } = require(mod + "leave/leave-report.service");
  const worker = await Test.createTestingModule({
    providers: [
      LeaveAccrualScheduler,
      { provide: ledger.constructor, useValue: ledger },
      { provide: report.constructor, useValue: report },
      { provide: LeavePolicyAccrualService, useValue: { runDue: async () => ({ busy: true }) } },
      { provide: LeaveReportService, useValue: { applyDue: async () => {} } },
    ],
  }).compile();
  const closed = async () => (await report.list(actor, { year: 2026, month: 11, employeeId: id })).items[0].closed;
  const auditKey = { action: "compensation.auto_close", entityId: leaveTypeId + ":2026-11" };
  const close = mock.method(report, "autoClose");
  mock.timers.enable({ apis: ["Date", "setInterval", "setTimeout"], now: Date.parse("2026-12-04T23:58:17+07:00") });
  try {
    await worker.init();
    mock.timers.tick(60_000);
    assert.equal(close.mock.callCount(), 1);
    await close.mock.calls[0].result;
    assert.equal(await closed(), false);
    assert.equal(await p.auditLog.count({ where: auditKey }), 0);

    mock.timers.tick(60_000);
    assert.equal(close.mock.callCount(), 2);
    assert.ok((await close.mock.calls[1].result) > 0);
    assert.equal(await closed(), true);
    mock.timers.tick(3_600_000);
    assert.equal(close.mock.callCount(), 3);
    assert.equal(await close.mock.calls[2].result, 0);
    assert.equal(await p.auditLog.count({ where: auditKey }), 1);
    console.log("LV-41: Nest timer 23:59:17 open, 00:00:17 closed, hourly replay one audit OK");
  } finally {
    await worker.close();
    mock.reset();
  }
}

async function verifyCrossYearHistory() {
  const { id } = await p.employee.findUniqueOrThrow({ where: { code: "QA22E" } });
  const author = await p.employee.findUniqueOrThrow({ where: { code: "QA22B" } });
  const account = await p.userAccount.findFirstOrThrow();
  const actor = { ...user, account: { ...user.account, id: account.id, employeeId: author.id } };
  const { settings } = await report.settings(actor);
  await report.saveSettings(actor, {
    ...settings, rules: [{ ...settings.rules[0], expiry: "next-3", advance: false, maxHours: 0 }],
  });
  await report.change(actor, { action: "reopen", employeeIds: [id], date: "2026-11-01", operationId: randomUUID() });
  for (const [date, hours, reasonCode] of [
    ["2025-12-31", 2], ["2026-11-30", 2.5], ["2026-12-10", -0.75], ["2026-12-13", 1.25, "other"],
  ]) {
    await report.change(actor, {
      action: hours > 0 ? "add" : "use", employeeIds: [id], date, hours: Math.abs(hours),
      operationId: randomUUID(), reasonCode, note: "QA " + date,
    });
  }
  const data = await report.list(actor, { year: 2026, employeeId: id });
  assert.deepEqual(data.history.map(r => [r.date, r.minutes, r.reasonCode, r.expires]), [
    ["2026-12-13", 75, "other", "2027-03-31"],
    ["2026-12-10", 45, "manual", null],
    ["2026-11-30", 150, "manual", "2027-03-31"],
    ["2025-12-31", 120, "manual", "2026-03-31"],
  ]);
  assert.ok(data.history.every(r => r.manual && r.actor === author.fullName && r.note === "QA " + r.date));
  assert.equal(data.items[0].actual, 3);
  assert.equal(data.months[0].opening, 2.5);
  assert.equal(data.items[0].expired, 2);
  console.log("LV-41: four original postings across years, expiry, reasons and scoped actor OK");
}

// AT-39. Compare both reports on the same QA database, holding all fields
// except approval status constant for the 45-minute compensatory request.
async function verifyOvertimeStatus() {
  const { id, startDate } = await p.employee.findUniqueOrThrow({ where: { code: "QA22E" } });
  const reports = service("attendance/attendance-reports.service", "AttendanceReportsService", p,
    { ...scope, employeeWhere: () => ({ id }) }, audit, { timezone: async () => "Asia/Ho_Chi_Minh" });
  const date = "2025-12-30";
  const request = await p.request.create({ data: {
    code: "QA-" + randomUUID(), requesterId: id, type: "overtime", status: "rejected",
    title: "AT-39 QA", fromDate: new Date(date), toDate: new Date(date),
    payload: { date, fromTime: "19:00", toTime: "19:45", minutes: 45, kind: "weekday",
      compensationMode: "leave", attendanceCloseRequested: false },
  } });
  try {
    await p.employee.update({ where: { id }, data: { startDate: new Date("2025-01-01") } });
    for (const status of ["rejected", "approved"]) {
      await p.request.update({ where: { id: request.id }, data: { status } });
      for (const key of ["overtime", "overtime-actual"]) {
        const result = await reports.report(user, key, { from: date, to: date });
        assert.equal(result.total, status === "approved" ? 1 : 0, key + " " + status);
        if (status === "approved") {
          const { cells } = result.rows[0];
          assert.equal(cells.date, date);
          assert.equal(key === "overtime" ? cells.leaveHours : cells.hours, 0.75);
        }
      }
    }
  } finally {
    await p.employee.update({ where: { id }, data: { startDate } });
    await p.request.delete({ where: { id: request.id } });
  }
  console.log("AT-39: rejected and approved overtime in both reports OK");
}

run()
  .then(verifyPolicies)
  .then(verifyCrossYearHistory)
  .then(verifyOvertimeStatus)
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => p.$disconnect());
