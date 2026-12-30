import { PayrollTemplateScheduler } from "./payroll-template.scheduler";

function setup() {
  let created = false;
  const prisma = {
    payrollTemplate: { findMany: jest.fn().mockResolvedValue([{ id: "template", currentVersion: 2 }]) },
    payrollTemplateVersion: { findUnique: jest.fn().mockResolvedValue({ configuration: { autoCreate: { mode: "day", day: 5, month: "previous" } } }), findMany: jest.fn().mockResolvedValue([]) },
    payrollCycle: { findFirst: jest.fn(async () => created ? { id: "cycle" } : null) },
    auditLog: { findFirst: jest.fn().mockResolvedValue({ actorAccountId: "actor", createdAt: new Date("2027-01-01T00:00:00Z") }) },
    userAccount: { findUnique: jest.fn().mockResolvedValue({ id: "actor", accountStatus: "active", adminRole: "user", employee: { id: "employee" }, email: "", displayName: "QA" }) }
  };
  const scopes = { grantsFor: jest.fn().mockResolvedValue([{ key: "permission.payroll.manage", scope: "department" }]) };
  const cycles = { create: jest.fn(async () => { created = true; return { id: "cycle" }; }) };
  const runs = { calculateNew: jest.fn() };
  const scheduler = new PayrollTemplateScheduler(prisma as never, scopes as never, cycles as never, runs as never);
  return { prisma, scopes, cycles, runs, scheduler };
}
const now = new Date("2027-01-05T02:00:00Z");
it("creates the pinned latest version through the ordinary scoped service and does not duplicate on retry", async () => {
  const { scheduler, cycles, runs, scopes } = setup(); await scheduler.run(now); await scheduler.run(now);
  expect(runs.calculateNew.mock.calls.map(([, id]) => id)).toEqual(["cycle"]);
  expect(scopes.grantsFor).toHaveBeenCalledWith("actor", ["permission.payroll.manage"]);
  expect(cycles.create).toHaveBeenCalledTimes(1);
  expect(cycles.create).toHaveBeenCalledWith(expect.objectContaining({ account: expect.objectContaining({ id: "actor" }) }),
    { templateId: "template", templateVersion: 2, month: "2026-12" });
});
it("stops when the scheduling Admin has lost permission or has been disabled", async () => {
  const one = setup(); one.scopes.grantsFor.mockResolvedValue([]); await one.scheduler.run(now); expect(one.cycles.create).not.toHaveBeenCalled();
  const two = setup(); two.prisma.userAccount.findUnique.mockResolvedValue({ id: "actor", accountStatus: "disabled" } as never);
  await two.scheduler.run(now); expect(two.cycles.create).not.toHaveBeenCalled();
});
it("retries a temporarily unavailable source without creating an empty fallback cycle", async () => {
  const { scheduler, cycles } = setup(); cycles.create.mockRejectedValueOnce(new Error("attendance unlocked"));
  await scheduler.run(now); await scheduler.run(now); expect(cycles.create).toHaveBeenCalledTimes(2);
});

it("keeps a pending scheduled month after a later metadata-only version and uses the latest author's live rights", async () => {
  const { scheduler, prisma, cycles, scopes } = setup();
  prisma.payrollTemplateVersion.findMany.mockResolvedValue([{ number: 1, configuration: { autoCreate: { mode: "day", day: 5, month: "previous" } } }] as never);
  prisma.auditLog.findFirst.mockResolvedValueOnce({ actorAccountId: "latest-author", createdAt: new Date("2027-01-06T00:00:00Z") })
    .mockResolvedValueOnce({ createdAt: new Date("2027-01-01T00:00:00Z") } as never);
  prisma.userAccount.findUnique.mockResolvedValue({ id: "latest-author", accountStatus: "active", adminRole: "user", employee: { id: "employee" }, email: "", displayName: "QA" });
  await scheduler.run(new Date("2027-01-06T02:00:00Z"));
  expect(scopes.grantsFor).toHaveBeenCalledWith("latest-author", ["permission.payroll.manage"]);
  expect(cycles.create).toHaveBeenCalledWith(expect.objectContaining({ account: expect.objectContaining({ id: "latest-author" }) }),
    { templateId: "template", templateVersion: 2, month: "2026-12" });
});

it("does not backdate a newly enabled or changed schedule", async () => {
  const { scheduler, prisma, cycles } = setup();
  prisma.payrollTemplateVersion.findMany.mockResolvedValue([{ number: 1, configuration: { autoCreate: { mode: "none", month: "current" } } }] as never);
  prisma.auditLog.findFirst.mockResolvedValue({ actorAccountId: "actor", createdAt: new Date("2027-01-06T00:00:00Z") });
  await scheduler.run(new Date("2027-01-06T02:00:00Z"));
  expect(cycles.create).not.toHaveBeenCalled();
});

it("does not create months that passed while the template was inactive", async () => {
  const { scheduler, prisma, cycles } = setup();
  prisma.auditLog.findFirst.mockImplementation(async ({ where }: { where: { action: unknown } }) => ({ actorAccountId: "actor",
    createdAt: new Date(where.action === "payroll_template.activate" ? "2027-01-06T00:00:00Z" : "2027-01-01T00:00:00Z") }));
  await scheduler.run(new Date("2027-01-06T02:00:00Z"));
  expect(cycles.create).not.toHaveBeenCalled();
});
