import { Prisma } from "@prisma/client";
import type { AuditService } from "../../common/audit/audit.service";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PayrollCyclePreviewService } from "./payroll-cycle-preview.service";

const user: AuthenticatedUser = {
  sub: "admin", roles: [], claims: {},
  account: { id: "admin", email: "admin@helios.test", displayName: "Admin", employeeId: null, adminRole: "system_admin", accountStatus: "active", effectivePermissionKeys: [] }
};
const lockedPeriods = [
  { month: "2026-01", lockedAt: new Date("2026-02-02T00:00:00Z") },
  { month: "2026-02", lockedAt: new Date("2026-03-02T00:00:00Z") }
];
const day = (work: string, leave: string, overtimeMinutes: number) => ({
  workUnits: new Prisma.Decimal(work), paidLeaveUnits: new Prisma.Decimal(leave), overtimeMinutes
});
const input = { employeeId: "employee" };

function setup(periods = lockedPeriods, days = [day("0.10", "0.30", 45), day("0.20", "0.25", 15)]) {
  const tx = {
    payrollCycle: { findUnique: jest.fn().mockResolvedValue({
      status: "draft", periodStart: new Date("2026-01-01"), periodEnd: new Date("2026-02-28"),
      pinnedTemplate: {
        templateId: "template", number: 1,
        columns: [
          { source: "system", key: "CONG", label: "Công", value: "CAL_WORKDAY", aggregate: "sum" },
          { source: "formula", key: "KET_QUA", label: "Kết quả thử", value: "CONG * 100", aggregate: "sum" }
        ]
      }
    }) },
    employee: { findFirst: jest.fn().mockResolvedValue({
      id: "employee", startDate: new Date("2026-01-30T17:00:00Z"), endDate: new Date("2026-01-31T17:00:00Z")
    }) },
    attendancePolicy: { findUnique: jest.fn().mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh" }) },
    attendancePeriod: { findMany: jest.fn().mockResolvedValue(periods) },
    attendanceDay: { findMany: jest.fn().mockResolvedValue(days) },
    auditLog: { create: jest.fn() }
  };
  const prisma = { $transaction: jest.fn(async (work: (transaction: typeof tx) => unknown) => work(tx)) };
  const audit = { contextFields: () => ({}) };
  const scopes = { resolve: jest.fn(), employeeWhere: jest.fn().mockReturnValue({ departmentId: "department" }) };
  return {
    tx,
    service: new PayrollCyclePreviewService(
      prisma as unknown as PrismaService, audit as AuditService, scopes as unknown as DataScopeService
    )
  };
}

it("requires an independently locked record for every month even when the employee uses only part of the cycle", async () => {
  const { service, tx } = setup([lockedPeriods[0]]);
  await expect(service.preview(user, "cycle", input)).rejects.toThrow("Chưa chốt bảng công tháng 2026-02");
  expect(tx.attendanceDay.findMany).not.toHaveBeenCalled();
  expect(tx.auditLog.create).not.toHaveBeenCalled();
});

it("reports a missing day instead of counting it as zero", async () => {
  const { service, tx } = setup(lockedPeriods, [day("0.10", "0.30", 45)]);
  await expect(service.preview(user, "cycle", input)).rejects.toThrow("còn thiếu 1 ngày");
  expect(tx.auditLog.create).not.toHaveBeenCalled();
});

it("uses the pinned formula, reads only days of employment, and excludes amounts from the audit", async () => {
  const { service, tx } = setup();
  const preview = await service.preview(user, "cycle", input);
  expect(preview.result.totals.KET_QUA).toBe("30");
  expect(preview.attendance).toEqual({ CAL_WORKDAY: "0.3", PAID_LEAVE_UNITS: "0.55", OVERTIME_MINUTES: "60" });
  expect(tx.employee.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: {
    AND: [{ id: "employee" }, { departmentId: "department" }]
  } }));
  expect(tx.attendanceDay.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
    employeeId: "employee", workDate: { gte: new Date("2026-01-31"), lte: new Date("2026-02-01") }
  } }));
  expect(tx.auditLog.create).toHaveBeenCalledWith({ data: {
    actorId: null, actorAccountId: "admin", action: "payroll_cycle.preview", entityType: "PayrollCycle", entityId: "cycle",
    afterValue: {
      employeeId: "employee", template: { id: "template", version: 1 },
      sources: lockedPeriods.map(({ month, lockedAt }) => ({ month, lockedAt: lockedAt.toISOString() })),
      from: "2026-01-31", to: "2026-02-01"
    }
  } });
});
