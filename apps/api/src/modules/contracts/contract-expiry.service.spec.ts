import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { NotificationsService } from "../notifications/notifications.service";
import { ContractExpiryService } from "./contract-expiry.service";

const now = new Date("2026-12-01T17:10:00Z"); // 02/12 in Vietnam
const row = {
  id: "contract", code: "HD-001", type: "12 months", endDate: new Date("2026-12-09T00:00:00Z"),
  employee: { id: "employee", fullName: "Nhân viên QA", departmentId: "sales", department: { name: "Kinh doanh" }, manager: { userAccount: { id: "manager", accountStatus: "active" } } }
};

function setup() {
  const findMany = jest.fn().mockResolvedValue([row]);
  const findUnique = jest.fn().mockResolvedValue(null);
  const createMany = jest.fn().mockResolvedValue({ count: 1 });
  const account = (id: string) => ({ id, adminRole: "user", accountStatus: "active", displayName: id, email: "", employee: null });
  const prisma = {
    contract: { findMany },
    userAccount: { findMany: jest.fn().mockResolvedValue(["hr", "scoped-out", "no-grant"].map(account)) },
    contractExpiryReminder: { findUnique, createMany }
  };
  const scopes = {
    grantsFor: jest.fn((id: string) => id === "no-grant" ? [] : [{}]),
    resolve: jest.fn((user: AuthenticatedUser) => ({ level: "department", employeeIds: [], departmentIds: user.account?.id === "hr" ? ["sales"] : ["other"] })),
    viaEmployee: jest.fn(() => ({ employee: { departmentId: "sales" } }))
  };
  const notify = jest.fn().mockResolvedValue({ queued: true });
  const service = new ContractExpiryService(prisma as unknown as PrismaService, scopes as unknown as DataScopeService, { notify } as unknown as NotificationsService);
  return { service, findMany, findUnique, createMany, notify };
}

describe("contract expiry", () => {
  it("applies the data scope and counts calendar days in Vietnam", async () => {
    const { service, findMany } = setup();
    await expect(service.list({ account: null } as AuthenticatedUser, 30, now)).resolves.toEqual([
      expect.objectContaining({ id: "contract", daysRemaining: 7, endDate: "2026-12-09" })
    ]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: "active", employee: { departmentId: "sales" },
        startDate: { lt: new Date("2026-12-03T00:00:00Z") },
        endDate: { gte: new Date("2026-12-02T00:00:00Z"), lt: new Date("2027-01-02T00:00:00Z") } }
    }));
  });

  it("selects all three milestones and notifies the scoped HR and direct manager once", async () => {
    const { service, findMany, findUnique, createMany, notify } = setup();
    const milestones = ["2027-01-01", "2026-12-17", "2026-12-09"];
    await expect(service.sendDue(now)).resolves.toBe(1);
    expect(findMany.mock.calls[0][0].where.OR.map(({ endDate }: { endDate: { gte: Date } }) => endDate.gte.toISOString().slice(0, 10))).toEqual(milestones);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({
      event: "contract.expiring", recipients: { accountIds: ["hr"] },
      data: { contractId: "contract", endDate: "2026-12-09", daysBefore: 7 }
    }), { jobId: "contract-expiring-contract-2026-12-09-7" });
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({
      recipients: { accountIds: ["manager"] }
    }), { jobId: "contract-expiring-contract-2026-12-09-7-manager" });
    expect(notify.mock.calls[1][0]).not.toHaveProperty("link");
    expect(createMany).toHaveBeenCalledWith({ data: [{ contractId: "contract", endDate: row.endDate, daysBefore: 7 }], skipDuplicates: true });
    findUnique.mockResolvedValueOnce({});
    await expect(service.sendDue(now)).resolves.toBe(0);
    expect(notify).toHaveBeenCalledTimes(2);
  });

  it("leaves a failed queue submission retryable", async () => {
    const { service, createMany, notify } = setup();
    notify.mockRejectedValueOnce(new Error("queue unavailable"));
    await expect(service.sendDue(now)).resolves.toBe(0);
    expect(createMany).not.toHaveBeenCalled();
    await expect(service.sendDue(now)).resolves.toBe(1);
  });
});
