import { ConflictException, ForbiddenException, ServiceUnavailableException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PayrollCalculationRunsService } from "./payroll-calculation-runs.service";

const actor: AuthenticatedUser = { sub: "actor", roles: [], claims: {}, account: {
  id: "account", employeeId: null, email: "qa@helios.test", displayName: "QA", adminRole: "system_admin",
  accountStatus: "active", effectivePermissionKeys: []
} };

function setup() {
  const run = { id: "run", payrollCycleId: "cycle", requestedById: "account", status: "queued", total: 2,
    targets: [{ employeeId: "a", revision: "2026-12-01T00:00:00.000Z" }, { employeeId: "b" }],
    processed: [] as string[], errors: [] as { employeeId: string; code: string }[], completed: 0,
    createdAt: new Date("2026-12-01"), startedAt: null, finishedAt: null };
  const prisma = {
    $transaction: jest.fn(), $queryRaw: jest.fn(),
    payrollCycle: { findFirst: jest.fn().mockResolvedValue({ id: "cycle" }), findUniqueOrThrow: jest.fn().mockResolvedValue({
      status: "draft", pinnedTemplate: { columns: [] }, calculationOutputs: { netKey: "NET" },
      members: [{ employeeId: "a" }, { employeeId: "b" }], items: [{ employeeId: "a", updatedAt: new Date("2026-12-01") }]
    }) },
    payrollCalculationRun: { findUnique: jest.fn().mockResolvedValue(run), findUniqueOrThrow: jest.fn().mockResolvedValue(run), findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue(run), update: jest.fn().mockImplementation(async ({ data }) => Object.assign(run, data)),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    userAccount: { findUnique: jest.fn().mockResolvedValue({ ...actor.account, keycloakUserId: "actor", employee: null, sessionsRevokedAt: null }) },
    employee: { findMany: jest.fn().mockResolvedValue([]) }, auditLog: { create: jest.fn() }
  };
  prisma.$transaction.mockImplementation(async work => work(prisma));
  const scopes = { resolve: jest.fn().mockResolvedValue({ level: "company" }), grantsFor: jest.fn().mockResolvedValue([{ key: "permission.payroll.manage" }]), viaEmployee: jest.fn() };
  const queue = { add: jest.fn().mockResolvedValue({ id: "run" }) };
  const calculation = { refreshSource: jest.fn(), calculate: jest.fn().mockResolvedValue({ id: "row" }) };
  const service = new PayrollCalculationRunsService(prisma as never, scopes as never, queue as never, calculation as never, { contextFields: () => ({}) } as never);
  return { service, run, prisma, scopes, queue, calculation };
}

it("calculates saved and pending members with their captured revisions, keeping amounts out of audit", async () => {
  const { service, run, calculation, prisma } = setup();
  await service.run("run");
  expect(calculation.calculate.mock.calls.map(call => call.slice(1))).toEqual([
    ["cycle", { employeeId: "a", expectedRevision: "2026-12-01T00:00:00.000Z" }, "run"],
    ["cycle", { employeeId: "b" }, "run"]
  ]);
  expect(calculation.refreshSource.mock.calls.map(call => call.slice(1))).toEqual([["cycle", ["a", "b"]]]);
  expect(run).toMatchObject({ status: "completed", completed: 2, errors: [] });
  expect(prisma.auditLog.create.mock.calls[0][0].data.afterValue).toEqual({ runId: "run", count: 2, failed: 0 });
});

it("keeps row failures separate and completes the remaining employee", async () => {
  const { service, calculation, run } = setup();
  calculation.calculate.mockRejectedValueOnce(new ConflictException("salary source changed"));
  await service.run("run");
  expect(calculation.calculate).toHaveBeenCalledTimes(2);
  expect(run).toMatchObject({ status: "failed", completed: 2, errors: [{ employeeId: "a", code: "source" }] });
});

it("keeps every old result and says why when the requester cannot read the attendance board", async () => {
  const { service, calculation, run } = setup();
  calculation.refreshSource.mockRejectedValue(new ForbiddenException());
  await service.run("run");
  expect(calculation.calculate).not.toHaveBeenCalled();
  expect(run).toMatchObject({ status: "failed", completed: 0, errors: [{ employeeId: "", code: "attendance" }] });
});

it("resumes only unprocessed rows after a worker interruption", async () => {
  const { service, run, calculation } = setup();
  run.processed = ["a"]; run.completed = 1; run.status = "running";
  await service.run("run");
  expect(calculation.calculate).toHaveBeenCalledTimes(1);
  expect(calculation.calculate.mock.calls[0][2]).toEqual({ employeeId: "b" });
});

it("does not rerun an already completed or failed job", async () => {
  const { service, run, calculation } = setup();
  for (const status of ["completed", "failed"]) { run.status = status; await service.run("run"); }
  expect(calculation.calculate).not.toHaveBeenCalled();
});

it("rechecks account status and permission before each employee", async () => {
  const { service, prisma, calculation, run } = setup();
  prisma.userAccount.findUnique.mockResolvedValueOnce({ ...actor.account, keycloakUserId: "actor", employee: null, sessionsRevokedAt: null })
    .mockResolvedValueOnce({ ...actor.account, accountStatus: "locked" });
  await service.run("run");
  expect(calculation.calculate).toHaveBeenCalledTimes(1);
  expect(run.status).toBe("failed");
  expect(run.errors.at(-1)?.code).toBe("access");
});

it("does not use a queued permission grant after revocation", async () => {
  const { service, prisma, scopes, calculation } = setup();
  prisma.userAccount.findUnique.mockResolvedValue({ ...actor.account, adminRole: "user", employee: null, sessionsRevokedAt: null });
  scopes.grantsFor.mockResolvedValue([]);
  await service.run("run");
  expect(calculation.calculate).not.toHaveBeenCalled();
});

it("refuses to queue a cycle outside current scope", async () => {
  const { service, prisma, queue } = setup();
  prisma.payrollCycle.findFirst.mockResolvedValue(null);
  await expect(service.request(actor, "cycle")).rejects.toBeInstanceOf(ForbiddenException);
  expect(queue.add).not.toHaveBeenCalled();
});

it("uses one stable queue job for repeated requests while the cycle is pending", async () => {
  const { service, prisma, run, queue } = setup();
  prisma.payrollCalculationRun.findFirst.mockResolvedValue(run);
  await service.request(actor, "cycle"); await service.request(actor, "cycle");
  expect(prisma.payrollCalculationRun.create).not.toHaveBeenCalled();
  expect(queue.add.mock.calls.every(call => call[3].jobId === "run")).toBe(true);
});

it("marks enqueue failure and reports unavailable instead of pretending a calculation started", async () => {
  const { service, queue, prisma } = setup(); queue.add.mockRejectedValue(new Error("Redis"));
  await expect(service.request(actor, "cycle")).rejects.toBeInstanceOf(ServiceUnavailableException);
  expect(prisma.payrollCalculationRun.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "failed" }) }));
});

it("stores IDs and revisions, with no user token or monetary values in the queued payload", async () => {
  const { service, queue, prisma } = setup(); await service.request(actor, "cycle");
  expect(queue.add.mock.calls[0][2]).toEqual({ runId: "run" });
  expect(prisma.payrollCalculationRun.create.mock.calls[0][0].data.targets).toEqual([
    { employeeId: "a", revision: "2026-12-01T00:00:00.000Z" }, { employeeId: "b" }
  ]);
});

it("calculates only the people without a result when they join", async () => {
  const { service, prisma } = setup(); await service.calculateNew(actor, "cycle");
  expect(prisma.payrollCalculationRun.create.mock.calls[0][0].data).toMatchObject({ targets: [{ employeeId: "b" }], total: 1 });
});

it("repeats the whole payroll when its last run failed, so those errors stay visible", async () => {
  const { service, prisma } = setup();
  prisma.payrollCalculationRun.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ status: "failed" });
  await service.calculateNew(actor, "cycle");
  expect(prisma.payrollCalculationRun.create.mock.calls[0][0].data.total).toBe(2);
});

it("adds people who join during a run to that run, which picks them up", async () => {
  const { service, prisma, run, calculation } = setup();
  run.targets = [{ employeeId: "a" }]; run.total = 1;
  prisma.payrollCalculationRun.findFirst.mockResolvedValue(run);
  calculation.calculate.mockImplementationOnce(async () => { await service.calculateNew(actor, "cycle"); });
  await service.run("run");
  expect(prisma.payrollCalculationRun.create).not.toHaveBeenCalled();
  expect(calculation.calculate.mock.calls.map((call) => call[2].employeeId)).toEqual(["a", "b"]);
  expect(run).toMatchObject({ status: "completed", completed: 2, total: 2 });
});

it("never fails the request that added the people", async () => {
  const { service, prisma, queue } = setup();
  queue.add.mockRejectedValue(new Error("Redis"));
  await expect(service.calculateNew(actor, "cycle")).resolves.toBeUndefined();
  prisma.payrollCycle.findUniqueOrThrow.mockResolvedValue({ status: "draft", pinnedTemplate: { columns: [] }, calculationOutputs: null, members: [], items: [] });
  await expect(service.calculateNew(actor, "cycle")).resolves.toBeUndefined();
});
