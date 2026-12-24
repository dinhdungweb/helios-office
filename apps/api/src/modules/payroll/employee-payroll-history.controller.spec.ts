import { Prisma } from "@prisma/client";
import { EmployeePayrollHistoryController } from "./employee-payroll-history.controller";
import { PayrollSecondaryAssignmentsController } from "./payroll-secondary-assignments.controller";

describe("HR-45 employee profile", () => {
  const viewer = {
    account: {
      id: "qa",
      employeeId: "viewer",
      adminRole: "user",
      effectivePermissionKeys: ["permission.payroll.view"],
    },
  };
  const scope = { departmentId: { in: ["allowed"] } };
  const scopes = { resolve: jest.fn(), employeeWhere: () => scope };
  const audit = { contextFields: () => ({}) };
  const person = "employee";
  const cycle = { id: "cycle", name: "November", periodStart: "2026-11-01", periodEnd: "2026-11-30" };
  const published = { status: "published", deletedAt: null };
  it("intersects live row restrictions and data scope before returning published gross and net only", async () => {
    const db = {
      userAccount: {
        findUnique: jest.fn().mockResolvedValue({ employee: { id: "viewer", departmentId: "other" } }),
      },
      department: { findMany: jest.fn().mockResolvedValue([]) },
      payrollCycle: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: cycle.id,
            configuration: { viewerRules: [{ subjects: [{ type: "employee", id: "another" }], scope: "all" }] },
          },
        ]),
      },
      payrollItem: { findMany: jest.fn().mockResolvedValue([]) },
      auditLog: { create: jest.fn() },
    };
    const service = new EmployeePayrollHistoryController(
      db as never,
      scopes as never,
      {} as never,
      audit as never,
    );
    expect(await service.history(viewer as never, person)).toEqual([]);
    expect(db.payrollItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          employeeId: person,
          employee: scope,
          payrollCycle: published,
          OR: [{ payrollCycleId: cycle.id, employee: { departmentId: { in: [] } } }],
        },
      }),
    );
    expect(db.auditLog.create).not.toHaveBeenCalled();
    db.payrollCycle.findMany.mockResolvedValue([{ id: cycle.id, configuration: {} }]);
    db.payrollItem.findMany.mockResolvedValue([
      {
        payrollCycle: cycle,
        grossAmount: new Prisma.Decimal("412"),
        netAmount: new Prisma.Decimal("380.25"),
        currency: "USD",
        payload: { private: "private" },
      },
    ]);
    expect(await service.history(viewer as never, person)).toEqual([
      { ...cycle, currency: "USD", gross: "412", net: "380.25" },
    ]);
    expect(db.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ entityId: person, afterValue: { count: 1 } }),
    });
  });
  it("does not fetch amounts when published cycles are out of scope", async () => {
    const db = { payrollCycle: { findMany: jest.fn().mockResolvedValue([]) } };
    const service = new EmployeePayrollHistoryController(
      db as never,
      scopes as never,
      {} as never,
      audit as never,
    );
    expect(await service.history(viewer as never, person)).toEqual([]);
    expect(db.payrollCycle.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { ...published, items: { some: { employeeId: person, employee: scope } } },
      }),
    );
  });
  it("rejects mixed employees, unprivileged submissions and incomplete job data", async () => {
    const service = new PayrollSecondaryAssignmentsController({} as never, audit as never);
    const row = {
      employeeId: person,
      departmentId: "team",
      startsOn: "2026-12-01",
      positionId: "pos",
      jobTitleId: "title",
    };
    const admin = { account: { adminRole: "system_admin" } } as never;
    await expect(service.batch(viewer as never, { rows: [row] })).rejects.toThrow("Forbidden");
    await expect(service.batch(admin, { rows: [row, { ...row, employeeId: "other" }] })).rejects.toThrow(
      "nhân sự",
    );
    await expect(service.batch(admin, { rows: [{ ...row, positionId: "" }] })).rejects.toThrow("vị trí");
  });
});
