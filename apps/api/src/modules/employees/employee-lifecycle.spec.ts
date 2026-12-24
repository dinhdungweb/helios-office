import { ConflictException } from "@nestjs/common";
import type { EmployeeTermination } from "@prisma/client";
import { EmployeeLifecycleService } from "./employee-lifecycle.service";

const lastWorkingDate = new Date("2099-12-01T00:00:00.000Z");
const afterMidnight = new Date("2099-12-01T17:00:00.000Z");
const record: EmployeeTermination = {
  id: "termination",
  employeeId: "employee",
  requestId: null,
  lastWorkingDate,
  reason: "Lý do thử",
  handover: null,
  snapshot: {
    employee: { status: "active", endDate: null },
    contracts: [{ id: "contract", status: "active", terminatedAt: null, terminationReason: null, terminationNote: null }],
    salary: [{ id: "salary", effectiveTo: null }]
  },
  createdById: null,
  createdAt: new Date("2099-10-01"),
  cancelledAt: null,
  completedAt: null,
  lockedAccountId: null,
  accountLockedAt: null,
  keycloakSyncedAt: null
};

function setup() {
  const account = { id: "account", adminRole: "user", accountStatus: "active" };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ id: record.employeeId }]),
    employee: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ status: "active", endDate: null, startDate: new Date("2025-12-01"), userAccount: account }),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 })
    },
    employeeEmploymentEvent: {updateMany:jest.fn().mockResolvedValue({count:0})},
    employeeEmploymentState: {update:jest.fn()},
    employeeTermination: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue(record),
      update: jest.fn().mockResolvedValue(record)
    },
    contract: {
      findMany: jest.fn().mockResolvedValue([{ id: "contract", status: "active", terminatedAt: null, terminationReason: null, terminationNote: null }]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 })
    },
    salaryProfile: {
      findMany: jest.fn().mockResolvedValue([{ id: "salary", effectiveTo: null }]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 })
    },
    employeeWorkHistory: { create: jest.fn(), deleteMany: jest.fn() },
    userAccount: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    approvalAssignee: {
      findMany: jest.fn().mockResolvedValue([{ id: "assignee", step: { requestId: "approval" } }]),
      updateMany: jest.fn()
    },
    request: { updateMany: jest.fn() },
    auditLog: { create: jest.fn() }
  };
  const prisma = {
    $transaction: (run: (client: typeof tx) => unknown) => run(tx),
    employeeTermination: { findMany: jest.fn().mockResolvedValue([]), update: jest.fn() },
    userAccount: { findUnique: jest.fn() }
  };
  const keycloak = { setUserEnabled: jest.fn(), logoutUser: jest.fn() };
  const service = new EmployeeLifecycleService(prisma as never, { contextFields: () => ({}) } as never, keycloak as never);
  return { service, prisma, tx, keycloak };
}

describe("EmployeeLifecycleService", () => {
  it("records the prior state and ends the contract and salary on the last working date", async () => {
    const { service, tx } = setup();
    await service.schedule("employee", { lastWorkingDate: "2099-12-01", reason: "Lý do thử" }, { accountId: "hr" });
    expect(tx.employeeTermination.create).toHaveBeenCalledWith({ data: expect.objectContaining({ snapshot: record.snapshot }) });
    expect(tx.employee.update).toHaveBeenCalledWith({
      where: { id: "employee" }, data: { endDate: lastWorkingDate, status: "offboarding" }
    });
    expect(tx.contract.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { status: "terminated", terminatedAt: lastWorkingDate, terminationReason: "termination_decision", terminationNote: "Lý do thử" }
    }));
    expect(tx.salaryProfile.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { effectiveTo: lastWorkingDate } }));
    expect(tx.employeeWorkHistory.create).toHaveBeenCalledWith({ data: expect.objectContaining({ kind: "termination", sourceId: record.id }) });
  });

  it("restores the snapshot only if the dates and status still match", async () => {
    const { service, tx } = setup();
    tx.employeeTermination.findFirst.mockResolvedValue(record);
    await service.cancel("employee", "Hủy thử", {});
    expect(tx.employee.updateMany).toHaveBeenCalledWith({
      where: { id: "employee", status: "offboarding", endDate: lastWorkingDate },
      data: { status: "active", endDate: null }
    });
    expect(tx.salaryProfile.updateMany).toHaveBeenCalledWith({
      where: { id: "salary", effectiveTo: lastWorkingDate },
      data: { effectiveTo: null }
    });
    expect(tx.employeeWorkHistory.deleteMany).toHaveBeenCalledWith({ where: { employeeId: "employee", kind: "termination", sourceId: record.id } });
  });

  it("rejects cancellation when the account is already locked", async () => {
    const { service, tx } = setup();
    tx.employeeTermination.findFirst.mockResolvedValue({ ...record, accountLockedAt: new Date() });
    await expect(service.cancel("employee", "Đã khóa", {})).rejects.toBeInstanceOf(ConflictException);
    expect(tx.employee.updateMany).not.toHaveBeenCalled();
  });

  it("uses the Vietnam day boundary, revokes sessions and flags affected requests", async () => {
    const { service, prisma, tx, keycloak } = setup();
    const locked = { ...record, accountLockedAt: afterMidnight, lockedAccountId: "account" };
    tx.employeeTermination.findFirst.mockResolvedValue(record);
    prisma.employeeTermination.findMany
      .mockResolvedValueOnce([]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([record]).mockResolvedValueOnce([locked]);
    prisma.userAccount.findUnique.mockResolvedValue({ keycloakUserId: "identity", accountStatus: "closed", sessionsRevokedAt: afterMidnight });
    expect(await service.processDue(new Date(afterMidnight.getTime() - 1))).toBe(0);
    expect(await service.processDue(afterMidnight)).toBe(1);
    expect(prisma.employeeTermination.findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: expect.objectContaining({ lastWorkingDate: { lt: lastWorkingDate } })
    }));
    expect(prisma.employeeTermination.findMany).toHaveBeenNthCalledWith(3, expect.objectContaining({
      where: expect.objectContaining({ lastWorkingDate: { lt: new Date("2099-12-02") } })
    }));
    expect(tx.userAccount.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: { accountStatus: "closed", closedAt: afterMidnight, sessionsRevokedAt: afterMidnight }
    }));
    expect(tx.request.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["approval"] }, status: "pending" }, data: { needsAttention: true, version: { increment: 1 } }
    });
    expect(keycloak.setUserEnabled).toHaveBeenCalledWith("identity", false);
    expect(keycloak.logoutUser).toHaveBeenCalledWith("identity");
  });
});

it("cancels only the selected departure, including its status event, and advances the revision", async () => {
  const {service,tx}=setup();
  tx.employeeTermination.findFirst.mockResolvedValue(record);
  tx.employeeEmploymentEvent.updateMany.mockResolvedValue({count:1});
  expect(await service.cancelIn(tx as never,"employee","Changed",{},undefined,"termination:stale")).toBe(false);
  expect(tx.employee.updateMany).not.toHaveBeenCalled();
  await service.cancel("employee","Changed",{accountId:"hr"});
  expect(tx.employeeEmploymentEvent.updateMany).toHaveBeenCalledWith({
    where:{employeeId:"employee",id:"termination:termination",cancelledAt:null},
    data:{cancelledAt:expect.any(Date),cancelledById:"hr",cancellationReason:"Changed"}
  });
  expect(tx.employeeEmploymentState.update).toHaveBeenCalledWith({where:{employeeId:"employee"},data:{version:{increment:1}}});
});
