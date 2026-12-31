import * as ddns from "../modules/attendance/attendance-ddns";
import { AttendanceDdnsScheduler } from "./attendance-ddns.scheduler";

const site = {
  id: "shop", ddnsHost: "shop.example.com", ddnsAddresses: ["113.160.12.9"], ddnsError: null,
  ddnsCheckedAt: new Date(5000), updatedAt: new Date(1000)
};
const next = { ddnsAddresses: ["113.160.12.10"], ddnsError: null, ddnsCheckedAt: new Date(6000) };

function setup() {
  const tx = {
    attendanceLocation: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    auditLog: { create: jest.fn() }
  };
  const prisma = {
    attendanceLocation: { findMany: jest.fn().mockResolvedValue([site]) },
    $transaction: jest.fn(async (task) => task(tx))
  };
  const lookup = jest.spyOn(ddns, "resolveDdns").mockResolvedValue(next);
  return { sync: new AttendanceDdnsScheduler(prisma as never), prisma, tx, lookup };
}

describe("DV-08 DDNS worker", () => {
  afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

  it("runs at startup and every 5 minutes without overlapping, then stops on shutdown", async () => {
    jest.useFakeTimers();
    const { sync, prisma, lookup } = setup();
    sync.onModuleInit();
    await sync.run();
    await jest.advanceTimersByTimeAsync(299999);
    expect(lookup).toHaveBeenCalledTimes(1);
    expect(prisma.attendanceLocation.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: "active", type: { in: ["ip", "wifi"] }, ddnsHost: { not: null } }
    }));
    await jest.advanceTimersByTimeAsync(1);
    expect(lookup).toHaveBeenCalledTimes(2);
    sync.onApplicationShutdown();
    await jest.advanceTimersByTimeAsync(300000);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("replaces the whole IP set with audit, conditioned on the original configuration and check time", async () => {
    const { sync, tx } = setup();
    await sync.run();
    expect(tx.attendanceLocation.updateMany).toHaveBeenCalledWith({
      where: { id: site.id, status: "active", ddnsHost: site.ddnsHost, updatedAt: site.updatedAt, ddnsCheckedAt: site.ddnsCheckedAt },
      data: { ...next, updatedAt: site.updatedAt }
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      action: "attendance_location.ddns", source: "domain", entityId: site.id,
      beforeValue: expect.objectContaining({ ddnsAddresses: site.ddnsAddresses }),
      afterValue: expect.objectContaining({ ddnsAddresses: next.ddnsAddresses })
    }) });
  });

  it("does not duplicate history for unchanged answers or results overtaken by another writer", async () => {
    const { sync, tx, lookup } = setup();
    lookup.mockResolvedValueOnce({ ...next, ddnsAddresses: site.ddnsAddresses });
    await sync.run();
    tx.attendanceLocation.updateMany.mockResolvedValueOnce({ count: 0 });
    await sync.run();
    expect(tx.attendanceLocation.updateMany).toHaveBeenCalledTimes(2);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it("removes a failed site's IPs and still processes the other stores", async () => {
    const { sync, prisma, tx, lookup } = setup();
    prisma.attendanceLocation.findMany.mockResolvedValue([site, { ...site, id: "second", ddnsHost: "second.example.com" }]);
    lookup.mockResolvedValueOnce({ ...next, ddnsError: "Lỗi DNS", ddnsAddresses: [] });
    await sync.run();
    expect(tx.auditLog.create).toHaveBeenCalledTimes(2);
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      entityId: site.id, afterValue: expect.objectContaining({ ddnsAddresses: [], ddnsError: "Lỗi DNS" })
    }) });
  });
});
