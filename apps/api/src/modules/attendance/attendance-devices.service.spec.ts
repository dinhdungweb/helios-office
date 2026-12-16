import { ConflictException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AttendanceDevicesService } from "./attendance-devices.service";
import { AttendanceService } from "./attendance.service";

const device = (overrides: Record<string, unknown> = {}) => ({
  id: "dev-1",
  deviceId: "VP-01",
  deviceName: "Văn phòng",
  storeCode: null,
  workplaceId: null,
  workplace: null,
  note: null,
  status: "active",
  lastSyncAt: null,
  _count: { rawLogs: 0, syncErrors: 0 },
  ...overrides
});

function setup(stored = device()) {
  const prisma = {
    attendanceDevice: {
      findMany: jest.fn().mockResolvedValue([stored]),
      findUnique: jest.fn().mockResolvedValue(stored),
      create: jest.fn(async ({ data }) => device(data)),
      update: jest.fn(async ({ data }) => device({ ...stored, ...data })),
      delete: jest.fn()
    },
    attendancePolicy: { findUnique: jest.fn().mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh" }) },
    attendanceRawLog: { groupBy: jest.fn().mockResolvedValue([]) },
    $queryRaw: jest.fn().mockResolvedValue([]),
    workplace: { findUnique: jest.fn().mockResolvedValue({ id: "wp-1" }) },
    auditLog: { create: jest.fn() }
  };
  const scopes = { resolve: jest.fn().mockResolvedValue({ level: "department" }), employeeWhere: jest.fn().mockReturnValue({ departmentId: "allowed" }) };
  const recalc = { request: jest.fn().mockResolvedValue({ id: "job-1", status: "queued" }) };
  return { service: new AttendanceDevicesService(prisma as never, { contextFields: () => ({}) } as never, scopes as never, recalc as never, { prepare: () => ({}), view: () => ({configuredSecrets:[]}) } as never), prisma, scopes, recalc };
}

describe("AttendanceDevicesService (AT-19)", () => {
  it("lists devices with their log and error counts", async () => {
    await expect(setup(device({ _count: { rawLogs: 12, syncErrors: 2 } })).service.findAll()).resolves.toEqual([
      expect.objectContaining({ deviceId: "VP-01", logCount: 12, errorCount: 2 })
    ]);
  });

  it("registers a device and reports a duplicate id clearly", async () => {
    const { service, prisma } = setup();
    await expect(service.create({ deviceId: " NGT-01 ", deviceName: "Cửa hàng NGT", workplaceId: "wp-1" })).resolves.toMatchObject({ deviceId: "NGT-01", status: "active" });

    prisma.attendanceDevice.create.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "7" }));
    await expect(service.create({ deviceId: "VP-01" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("audits turning a device off", async () => {
    const { service, prisma } = setup();
    await service.update("dev-1", { status: "inactive" }, "emp-hr");
    expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "attendance_device.disable", entityType: "AttendanceDevice", actorId: "emp-hr" });
  });

  it("deletes only a device without logs", async () => {
    await expect(setup(device({ _count: { rawLogs: 3, syncErrors: 0 } })).service.remove("dev-1")).rejects.toThrow("hãy tắt máy");
    const { service, prisma } = setup();
    await expect(service.remove("dev-1")).resolves.toEqual({ id: "dev-1", deleted: true });
    expect(prisma.attendanceDevice.delete).toHaveBeenCalledWith({ where: { id: "dev-1" } });
  });
});

describe("AttendanceService.syncFromDevice with a turned-off device (AT-19)", () => {
  it("refuses the batch and keeps nothing", async () => {
    const prisma = {
      attendanceDevice: { findUnique: jest.fn().mockResolvedValue({ status: "inactive" }), upsert: jest.fn() },
      attendanceRawLog: { create: jest.fn() }
    };
    const calculation = { timezone: jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh") };
    const service = new AttendanceService(prisma as never, calculation as never, {} as never);

    await expect(service.syncFromDevice({ device_id: "VP-01", logs: [{ employee_code: "HL-003", punch_time: "2026-10-20 08:00:00" }] })).rejects.toThrow("đã bị tắt");
    expect(prisma.attendanceDevice.upsert).not.toHaveBeenCalled();
    expect(prisma.attendanceRawLog.create).not.toHaveBeenCalled();
  });
});

describe("AT-32 device settings and replay", () => {
  it("redacts encrypted provider settings from responses and audit snapshots", async () => {
    const { service, prisma } = setup(device({ connectorConfigEncrypted: "opaque-provider-ciphertext", machineType: "hanet" }));
    const result = await service.update("dev-1", { status: "inactive" });
    expect(result).not.toHaveProperty("connectorConfigEncrypted");
    const audit = prisma.auditLog.create.mock.calls[0][0].data;
    expect(audit.beforeValue.connectorConfigEncrypted).toBe("[configured]");
    expect(audit.afterValue.connectorConfigEncrypted).toBe("[configured]");
    expect(JSON.stringify(audit)).not.toContain("opaque-provider-ciphertext");
  });
  const caller = { sub: "qa", roles: [], claims: {}, account: { id: "account", employeeId: "hr" } } as never;
  it("persists metadata, creator and nullable settings without changing the legacy default", async () => {
    const { service, prisma } = setup();
    const saved = await service.create({ deviceId: "TS_+01", machineType: "zk", locationName: " Office ", ipAddress: " 127.0.0.1 ", storeCode: " QA ", syncFromDate: "2026-12-05", allowedPunches: "in", status: "inactive" }, "hr", { id: "account", name: "QA Admin" });
    expect(saved).toMatchObject({ deviceId: "TS_+01", locationName: "Office", ipAddress: "127.0.0.1", storeCode: "QA", syncFromDate: new Date("2026-12-05Z"), allowedPunches: "in", createdByName: "QA Admin", status: "inactive" });
    await service.update("dev-1", { ipAddress: null });
    expect(prisma.attendanceDevice.update.mock.calls[0][0].data).toEqual({ ipAddress: null });
    await expect(service.create({ deviceId: "QA", syncFromDate: "2026-02-30" })).rejects.toThrow();
    await expect(service.update("dev-1", { machineType: "invalid" })).rejects.toThrow();
  });
  it("reports distinct employee counts in both list and detail", async () => {
    const { service, prisma } = setup();
    prisma.$queryRaw.mockResolvedValue([{ deviceId: "VP-01", people: 3n }]);
    await expect(service.findOne("dev-1")).resolves.toMatchObject({ employeeCount: 3 });
    await expect(service.findAll()).resolves.toEqual([expect.objectContaining({ employeeCount: 3 })]);
  });
  it("queues only scoped employees and uses company midnight boundaries", async () => {
    const { service, prisma, recalc, scopes } = setup();
    prisma.attendanceRawLog.groupBy.mockResolvedValue([{ employeeId: "e1", _count: { _all: 2 } }] as never);
    await expect(service.reprocess(caller, "dev-1", "2026-12-04", "2026-12-05")).resolves.toMatchObject({ logs: 2, employees: 1, job: { id: "job-1" } });
    expect(scopes.resolve).toHaveBeenCalledWith(caller, ["attendance.device.manage"]);
    expect(prisma.attendanceRawLog.groupBy).toHaveBeenCalledWith(expect.objectContaining({ where: { deviceId: "VP-01", employee: { departmentId: "allowed" }, punchTime: { gte: new Date("2026-12-03T17:00:00Z"), lt: new Date("2026-12-05T17:00:00Z") } } }));
    expect(recalc.request).toHaveBeenCalledWith({ from: "2026-12-04", to: "2026-12-05", employeeIds: ["e1"], reason: "manual", requestedById: "hr" });
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "attendance_device.reprocess" }) }));
  });
  it("rejects paused machines and ranges preceding their sync date before reading logs", async () => {
    for (const override of [{status:"inactive"},{syncFromDate:new Date("2026-12-06Z")}]) {
      const { service, recalc, prisma } = setup(device(override));
      await expect(service.reprocess(caller,"dev-1","2026-12-04","2026-12-05")).rejects.toThrow(/tạm dừng|đồng bộ/);
      expect(prisma.attendanceRawLog.groupBy).not.toHaveBeenCalled();
      expect(recalc.request).not.toHaveBeenCalled();
    }
  });
  it("does not calculate an unfiltered scope for an empty device and rejects invalid ranges", async () => {
    const { service, recalc } = setup();
    await expect(service.reprocess(caller, "dev-1", "2026-12-05", "2026-12-05")).resolves.toMatchObject({ logs: 0, employees: 0, job: null });
    expect(recalc.request).not.toHaveBeenCalled();
    await expect(service.reprocess(caller, "dev-1", "2026-02-30", "2026-12-05")).rejects.toThrow();
    await expect(service.reprocess(caller, "dev-1", "2026-12-05", "2026-12-04")).rejects.toThrow();
    await expect(service.reprocess(caller, "dev-1", "2025-01-01", "2026-12-05")).rejects.toThrow();
  });
});

it("audits the before/after machine code and reports duplicate codes without a second event", async()=>{
 const {service,prisma}=setup(device());
 const saved=await service.update("dev-1",{deviceId:"QAAT321512B"});
 expect(saved.deviceId).toBe("QAAT321512B");
 expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({
  beforeValue:expect.objectContaining({deviceId:"VP-01"}),afterValue:expect.objectContaining({deviceId:"QAAT321512B"})
 })}));
 prisma.attendanceDevice.update.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError("duplicate",{code:"P2002",clientVersion:"7"}));
 await expect(service.update("dev-1",{deviceId:"DUP"})).rejects.toBeInstanceOf(ConflictException);
 await expect(service.update("dev-1",{deviceId:" "})).rejects.toThrow();
 expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
});
