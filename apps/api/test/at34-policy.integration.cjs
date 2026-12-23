// Run once after attendance-approval.integration.cjs on the same disposable local database.
require("reflect-metadata");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const url = new URL(process.env.DATABASE_URL);
assert.match(url.protocol, /^postgres(ql)?:$/);
assert.ok([...url.searchParams].every(([key, value]) => key === "schema" && value === "public"));
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/helios_at22_qa_\d+$/);
const { PrismaService } = require("../src/common/prisma/prisma.service");
const { LeavePolicySettingsService } = require("../src/modules/leave/leave-policy-settings.service");
const { LeavePolicyAccrualService } = require("../src/modules/leave/leave-policy-accrual.service");
const { LeaveReportService } = require("../src/modules/leave/leave-report.service");
const { LeaveBalancesService } = require("../src/modules/leave/leave-balances.service");
const { defaultLeavePolicy } = require("../src/modules/leave/leave-policy.types");

const db = new PrismaService();
const audit = { contextFields: () => ({}) };
const realNow = Date.now;
async function verifyTrial13155() {
  const day = new Date("2026-12-23T09:00:00+07:00");
  Date.now = () => day.getTime();
  const { departmentId } = await db.employee.findUniqueOrThrow({ where: { code: "QA22B" } });
  const staff = await db.employee.create({ data: {
    code: "AT34-" + randomUUID().slice(0, 8), fullName: "QA leave", departmentId, title: "QA",
    status: "active", startDate: new Date("2025-01-01"),
  } });
  const employeeId = staff.id;
  const scope = {
    employeeWhere: () => ({ id: employeeId }), resolve: async () => ({ level: "company" }),
    assertEmployeeInScope: async (_, id) => assert.equal(id, employeeId),
  };
  const settings = new LeavePolicySettingsService(db, audit, scope);
  const balances = new LeaveBalancesService(db, audit, scope);
  const accrual = new LeavePolicyAccrualService(db, settings, balances, audit);
  const reports = new LeaveReportService(db, scope, balances, audit, accrual, settings);
  await db.leaveType.upsert({
    where: { code: "annual" }, update: {},
    create: { code: "annual", name: "Annual QA", paid: true, deductsBalance: true, status: "active" },
  });
  await db.contract.createMany({ data: [
    { employeeId, type: "training", status: "superseded", startDate: new Date("2026-09-15"), endDate: new Date("2026-11-14") },
    { employeeId, type: "part-time", status: "active", startDate: new Date("2026-11-15"), endDate: new Date("2026-12-31") },
  ] });
  const policies = [
    { ...defaultLeavePolicy("shared", "2025-01"), contractTypes: ["permanent"], minimumWorkedDays: 20 },
    { ...defaultLeavePolicy("qa", "2026-07"), to: "2027-01", departments: [departmentId],
      contractTypes: ["training", "part-time"], startSource: "first_contract", accrueFrom: "eligibility",
      cycleMonth: 7, cycleEndMonth: 6, cycleEndYear: "next", advanceEnabled: true, advanceMode: "custom",
      advanceDays: 2, advanceMinimumMonths: 1, longUnpaidExcluded: true,
      longUnpaidLeaveCutoff: 15, longUnpaidReturnCutoff: 15 },
  ];
  await db.leavePolicySettings.upsert({ where: { id: "default" }, update: { policies }, create: { policies } });
  const check = async expected => {
    await accrual.recalculate(employeeId, 2026, undefined, day);
    const detail = await reports.detail({ account: { adminRole: "system_admin" } }, employeeId);
    assert.equal(detail.policyNumber, 2);
    assert.deepEqual(detail.months.slice(0, 3).map(row => row.remaining), expected);
    for (const [index, month] of [12, 11, 10].entries()) {
      const [row] = await reports.load({ year: 2026, month }, { level: "company" });
      assert.equal(row.advance, 2);
      assert.equal(row.remaining, expected[index]);
    }
  };
  await check([6, 5, 4]);
  const event = await db.employeeEmploymentEvent.create({ data: {
    employeeId, createdById: employeeId, status: "LEAVE_UNPAID",
    startsOn: new Date("2026-10-01"), endsOn: new Date("2026-10-30"),
  } });
  await check([5, 4, 2]);
  await check([5, 4, 2]);
  await db.employeeEmploymentEvent.update({ where: { id: event.id }, data: { cancelledAt: day } });
  await check([6, 5, 4]);
  console.log("AT-34/35: Trial 13155 monthly board and detail, suspension, replay and cancellation OK");
}
verifyTrial13155().finally(async () => {
  Date.now = realNow;
  await db.$disconnect();
});
