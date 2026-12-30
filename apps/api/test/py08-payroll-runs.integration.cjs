// PY-06 / PY-08: payrolls taken from open and locked attendance, created by the schedule, and joined while they are calculated.
// Runs the real worker, so from apps/api use an empty, migrated local database named helios_py08_qa_<number> and an empty Redis database:
// (set -a; . ../../.env.example; set +a; DATABASE_URL=… REDIS_URL=redis://127.0.0.1:6380/9 node -r ts-node/register/transpile-only test/py08-payroll-runs.integration.cjs)
require("reflect-metadata");
const assert = require("node:assert/strict");
const url = new URL(process.env.DATABASE_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/helios_py08_qa_\d+$/);
assert.match(process.env.REDIS_URL, /^redis:\/\/127\.0\.0\.1:6380\/[1-9]\d*$/);
const { Module } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const Redis = require("ioredis");
const src = (path, name) => require("../src/" + path)[name];
const { openPayrollCalculation } = require("../src/modules/payroll/payroll-money");
const { PrismaService } = require("../src/common/prisma/prisma.service");

const month = "2026-11", now = new Date("2026-12-30T05:00:00Z");
const day = (n) => new Date(`${month}-${String(n).padStart(2, "0")}`);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const redis = new Redis(process.env.REDIS_URL);
  assert.equal(await redis.dbsize(), 0, "Redis database must be empty");
  class App {}
  Module({ imports: [src("worker/worker.module", "WorkerModule"), src("modules/attendance/attendance.module", "AttendanceModule")] })(App);
  const app = await NestFactory.createApplicationContext(App, { logger: ["error", "warn"] });
  const get = (path, name) => app.get(src(path, name), { strict: false });
  const db = app.get(PrismaService, { strict: false });
  try {
    const templates = get("modules/payroll/payroll-templates.service", "PayrollTemplatesService");
    const cycles = get("modules/payroll/payroll-cycles.service", "PayrollCyclesService");
    const members = get("modules/payroll/payroll-cycle-mutations.service", "PayrollCycleMutationsService");
    const runs = get("modules/payroll/payroll-calculation-runs.service", "PayrollCalculationRunsService");
    const calculations = get("modules/payroll/payroll-cycle-calculation.service", "PayrollCycleCalculationService");
    const scheduler = get("worker/payroll-template.scheduler", "PayrollTemplateScheduler");
    const boards = get("modules/attendance/attendance-template.service", "AttendanceTemplateService");
    const periods = get("modules/attendance/attendance-template-period.service", "AttendanceTemplatePeriodService");
    const pii = get("common/pii/pii-cipher.service", "PiiCipherService");

    const account = await db.userAccount.create({ data: { keycloakUserId: "qa-py08", email: "qa-py08@helios.test", displayName: "QA", accountStatus: "active", adminRole: "system_admin" } });
    const user = { sub: "qa-py08", claims: {}, roles: [], account: { ...account, employeeId: null, effectivePermissionKeys: [] } };
    const department = await db.department.create({ data: { code: "QA-PY08", name: "Kho" } });
    const position = await db.jobPosition.create({ data: { code: "QA-PY08", name: "Nhân viên kho" } });
    const [a, b, c] = await Promise.all(["QA01", "QA02", "QA03", "QA04"].map((code) => db.employee.create({ data: {
      code, fullName: code, title: "Nhân viên kho", startDate: new Date("2026-01-01"), departmentId: department.id, positionId: position.id } })));

    const board = await boards.create(user, { name: "QA bảng công", active: true, fromDay: 1, toDay: 31, endNextMonth: false, effectiveFrom: "2026-01-01",
      subjectMode: "list", matchMode: "and", employeeIds: [a.id, b.id], departmentIds: [], positionIds: [], jobTitleIds: [], viewerIds: [], splitMode: "none",
      mealShiftFormula: "", mealOvertimeFormula: "", description: "" });
    for (let i = 0; i < 60 && await db.attendanceRecalcJob.count({ where: { status: { in: ["queued", "running"] } } }); i++) await wait(500);
    // QA01 works every weekday (21), QA02 the first ten (10), QA03 has attendance but is not on the board, QA04 has none.
    await db.attendanceDay.deleteMany({ where: { workDate: { gte: day(1), lte: day(30) } } });
    for (const [person, limit] of [[a, 21], [b, 10], [c, 5]]) {
      let worked = 0;
      await db.attendanceDay.createMany({ data: Array.from({ length: 30 }, (_, i) => {
        const works = ![0, 6].includes(day(i + 1).getUTCDay()) && worked < limit;
        if (works) worked++;
        return { employeeId: person.id, workDate: day(i + 1), workedMinutes: works ? 480 : 0, workUnits: works ? 1 : 0, status: works ? "on_time" : "day_off", lastChangeSource: "manual" };
      }) });
    }

    const type = (code, configuration, net = "CONG * 100000") => templates.create(user, { code, name: code, columns: [
      { key: "CONG", label: "Công", source: "system", value: "CAL_WORKDAY", aggregate: "sum" },
      { key: "THUC_LINH", label: "Thực lĩnh", source: "formula", value: net, aggregate: "sum" }
    ], configuration: { keyword: code, source: "attendance", departmentIds: [department.id], positionIds: [position.id], managerIds: [], followerIds: [],
      showPayslip: false, description: "", ...configuration } });
    const autoCreate = { mode: "day", day: 30, month: "previous" };
    const fromBoard = await type("QA_MAU", { attendanceTemplateId: board.id });
    const scheduled = await type("QA_LICH", { attendanceTemplateId: board.id, autoCreate });
    const company = await type("QA_CONGTY", { autoCreate });
    const manual = await type("QA_TAY", { source: "manual", departmentIds: [], positionIds: [] }, "500000");
    await db.auditLog.updateMany({ where: { entityType: "PayrollTemplate" }, data: { createdAt: new Date("2026-12-30T03:00:00Z") } });
    const create = (template) => cycles.create(user, { templateId: template.id, templateVersion: 1, month });
    const finished = async (cycleId) => {
      for (let i = 0; i < 120; i++) {
        const run = await db.payrollCalculationRun.findFirst({ where: { payrollCycleId: cycleId }, orderBy: { createdAt: "desc" } });
        if (run && ["completed", "failed"].includes(run.status)) return run;
        await wait(250);
      }
      assert.fail("The payroll was not calculated in time");
    };
    const results = async (cycleId) => Object.fromEntries((await db.payrollItem.findMany({ where: { payrollCycleId: cycleId }, include: { employee: { select: { code: true } } } }))
      .map((row) => [row.employee.code, Number(openPayrollCalculation(pii, row.calculationCipher).totals.THUC_LINH)]));
    const cycleOf = (template) => db.payrollCycle.findMany({ where: { templateId: template.id, deletedAt: null } });

    // An open board is enough, by hand and by the schedule, and recalculating takes its current figures (like 1Office).
    const recalculated = async (cycleId) => { await runs.request(user, cycleId); assert.equal((await finished(cycleId)).status, "completed"); return results(cycleId); };
    const lockOf = async (cycleId) => (await db.payrollCycle.findUniqueOrThrow({ where: { id: cycleId } })).application.attendanceTemplate.lockedAt;
    const worked = (person, n, workUnits) => db.attendanceDay.update({ where: { employeeId_workDate: { employeeId: person.id, workDate: day(n) } }, data: { workUnits, workedMinutes: workUnits * 480 } });
    const byHand = await create(fromBoard);
    await runs.calculateNew(user, byHand.id);
    assert.equal((await finished(byHand.id)).status, "completed");
    assert.deepEqual(await results(byHand.id), { QA01: 2100000, QA02: 1000000 });
    assert.equal(await lockOf(byHand.id), null);
    await worked(b, 30, 1);
    assert.deepEqual(await recalculated(byHand.id), { QA01: 2100000, QA02: 1100000 });
    await db.attendanceDay.deleteMany({ where: { employeeId: b.id, workDate: { gte: day(28) } } });
    assert.deepEqual(await recalculated(byHand.id), { QA01: 2100000, QA02: 1000000 });
    await db.attendanceDay.createMany({ data: [28, 29, 30].map((n) => ({ employeeId: b.id, workDate: day(n), workedMinutes: 0, workUnits: 0, status: "day_off", lastChangeSource: "manual" })) });
    const item = await db.payrollItem.findFirstOrThrow({ where: { payrollCycleId: byHand.id, employeeId: b.id } });
    await worked(b, 30, 0.5);
    await calculations.calculate(user, byHand.id, { employeeId: b.id, expectedRevision: item.updatedAt.toISOString() });
    assert.deepEqual(await results(byHand.id), { QA01: 2100000, QA02: 1050000 });
    await worked(b, 30, 0);
    console.log("OK bảng công chưa chốt: tạo được, tính lại lấy số mới, ngày chưa có kết quả là 0");

    await scheduler.run(now);
    const [planned] = await cycleOf(scheduled), [whole] = await cycleOf(company);
    for (const cycle of [planned, whole]) assert.equal((await finished(cycle.id)).status, "completed");
    assert.deepEqual(await results(planned.id), { QA01: 2100000, QA02: 1000000 });
    assert.deepEqual(await results(whole.id), { QA01: 2100000, QA02: 1000000, QA03: 500000 });
    await worked(c, 30, 1);
    assert.equal((await recalculated(whole.id)).QA03, 600000);
    await scheduler.run(now);
    assert.deepEqual([(await cycleOf(scheduled)).length, (await cycleOf(company)).length], [1, 1]);
    console.log("OK lịch tự tạo: không chờ chốt công, tạo rồi tự tính, không tạo trùng");

    // Once the board is locked its copy is used; reopening it brings the current figures back.
    await periods.change(user, board.id, { month, action: "lock" });
    assert.deepEqual(await recalculated(planned.id), { QA01: 2100000, QA02: 1000000 });
    assert.ok(await lockOf(planned.id));
    await worked(a, 30, 0);
    assert.deepEqual(await recalculated(planned.id), { QA01: 2100000, QA02: 1000000 });
    await periods.change(user, board.id, { month, action: "unlock", reason: "QA" });
    assert.deepEqual(await recalculated(planned.id), { QA01: 2000000, QA02: 1000000 });
    assert.equal(await lockOf(planned.id), null);
    console.log("OK đã chốt dùng bản chốt, mở chốt thì lấy lại số mới");

    // A month that has not started has no results at all: everyone is there with zero.
    const future = await cycles.create(user, { templateId: fromBoard.id, templateVersion: 1, month: "2027-02" });
    await runs.calculateNew(user, future.id);
    assert.equal((await finished(future.id)).status, "completed");
    assert.deepEqual(await results(future.id), { QA01: 0, QA02: 0 });
    console.log("OK tháng chưa có công: tính ra 0");

    // Two more people join while the first is being calculated: they finish in the same run.
    const open = await create(manual);
    const calculate = calculations.calculate.bind(calculations);
    let started, release;
    const paused = new Promise((resolve) => { started = resolve; }), resumed = new Promise((resolve) => { release = resolve; });
    calculations.calculate = async (...args) => { started(); await resumed; return calculate(...args); };
    const join = async (...people) => {
      await members.addMembers(user, open.id, { mode: "employees", employeeIds: people.map(({ id }) => id) });
      await runs.calculateNew(user, open.id);
    };
    await join(a);
    await paused;
    await join(b);
    await join(c);
    const active = await runs.latest(user, open.id);
    assert.deepEqual([active.status, active.total, active.completed], ["running", 3, 0]);
    release();
    const run = await finished(open.id);
    calculations.calculate = calculate;
    assert.deepEqual([run.status, run.completed, run.total, await db.payrollCalculationRun.count({ where: { payrollCycleId: open.id } })], ["completed", 3, 3, 1]);
    assert.deepEqual(await results(open.id), { QA01: 500000, QA02: 500000, QA03: 500000 });
    console.log("OK thêm người khi đang tính: cùng một lượt, đủ 3 người");
    console.log("PY-08 integration OK");
  } finally {
    await app.close();
    await redis.flushdb();
    await redis.quit();
  }
}
main().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });
