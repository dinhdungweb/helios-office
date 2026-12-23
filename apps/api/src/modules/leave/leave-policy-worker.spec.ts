import { LeavePolicyAccrualService } from "./leave-policy-accrual.service";
import { LeaveAccrualScheduler } from "../../worker/leave-accrual.scheduler";
describe("AT-35 worker scheduling", () => {
  function setup() {
    let stamp = new Date("2026-12-06Z");
    const aggregate = jest.fn(async () => ({
      _max: { updatedAt: stamp, calculatedAt: stamp },
    }));
    const prisma = {
      request: { aggregate },
      attendanceDay: { aggregate },
      employee: { aggregate, findMany: jest.fn().mockResolvedValue([]) },
      contract: { aggregate },
      leaveBalance: { aggregate },
      department: { aggregate },
      jobTitle: { aggregate },
    };
    const config = { revision: 0, monthlyStartDay: 1, policies: [] };
    const settings = { configuration: async () => config };
    const service = new LeavePolicyAccrualService(
      prisma as never,
      settings as never,
      {} as never,
      {} as never,
    );
    return {
      service,
      prisma,
      config,
      change: () => {
        stamp = new Date("2026-12-06T01:00:00Z");
      },
    };
  }
  it("skips unchanged work and invalidates on data or policy revision changes", async () => {
    const { service, prisma, config, change } = setup();
    const now = new Date("2026-12-06T02:00:00Z");
    await service.runDue(now);
    await service.runDue(now);
    expect(prisma.employee.findMany).toHaveBeenCalledTimes(1);
    change();
    await service.runDue(now);
    expect(prisma.employee.findMany).toHaveBeenCalledTimes(2);
    config.revision++;
    await service.runDue(now);
    expect(prisma.employee.findMany).toHaveBeenCalledTimes(3);
    await service.runDue(new Date("2026-12-07T02:00:00Z"));
    expect(prisma.employee.findMany).toHaveBeenCalledTimes(4);
  });
  it("does not run the fixed-rule accrual concurrently with policy reconciliation", async () => {
    const tick = jest.fn(),
      reports = { applyDue: jest.fn() },
      policies = {
        runDue: jest.fn().mockResolvedValue({ busy: true, managedIds: [] }),
      };
    const scheduler = new LeaveAccrualScheduler(
      { tick } as never,
      reports as never,
      policies as never,
      { autoClose: jest.fn() } as never,
    );
    await scheduler.run();
    expect(tick).not.toHaveBeenCalled();
    expect(reports.applyDue).not.toHaveBeenCalled();
  });
  it("passes managed employees to the legacy worker exclusion list", async () => {
    const tick = jest
        .fn()
        .mockResolvedValue({ accrued: 0, carried: 0, expired: 0 }),
      reports = { applyDue: jest.fn() },
      policies = {
        runDue: jest
          .fn()
          .mockResolvedValue({ busy: false, managedIds: ["qa"] }),
      };
    const scheduler = new LeaveAccrualScheduler(
      { tick } as never,
      reports as never,
      policies as never,
      { autoClose: jest.fn() } as never,
    );
    await scheduler.run();
    expect(tick).toHaveBeenCalledWith(expect.any(Date), ["qa"]);
    expect(reports.applyDue).toHaveBeenCalledTimes(1);
  });
});
