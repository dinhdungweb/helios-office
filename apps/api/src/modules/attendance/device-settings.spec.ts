import { AttendanceService } from "./attendance.service";
import { DeviceTransferHandler } from "./device-transfer.handler";
import { normalizeDeviceSettings } from "./device-settings";

describe("AT-32 ingestion configuration", () => {
  const make = (settings = {}) => {
    const prisma = { attendanceDevice: { findUnique: jest.fn().mockResolvedValue({ status: "active", ...settings }), upsert: jest.fn().mockResolvedValue({ deviceId: "QA" }) }, employee: { findMany: jest.fn().mockResolvedValue([{ id: "e1", code: "HL-003", attendanceCode: "23", status: "active" }]) }, attendanceRawLog: { create: jest.fn() }, attendanceSyncError: { create: jest.fn() } };
    const calc = { timezone: jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh"), recalculateForPunches: jest.fn(), getPolicy: jest.fn().mockResolvedValue({ attendanceCodeSource: "manual" }) };
    return { service: new AttendanceService(prisma as never, calc as never, {} as never), prisma, calc };
  };
  it("keeps the old sync response and a manually assigned location when agent omits store_code", async () => {
    const { service, prisma } = make();
    await expect(service.syncFromDevice({ device_id: "QA", logs: [{ employee_code: "23", punch_time: "2026-12-05 08:00:00" }] })).resolves.toEqual({ success: true, inserted: 1, duplicated: 0, failed: 0, errors: [] });
    expect(prisma.attendanceDevice.upsert.mock.calls[0][0].update).not.toHaveProperty("storeCode");
    expect(prisma.attendanceRawLog.create.mock.calls[0][0].data).toMatchObject({ employeeId: "e1", direction: null });
  });
  it("uses company local date cutoff, ignores forbidden direction and labels untagged single-direction punches", async () => {
    const { service, prisma, calc } = make({ syncFromDate: new Date("2026-12-05Z"), allowedPunches: "in" });
    await expect(service.syncFromDevice({ device_id: "QA", logs: [
      { employee_code: "23", punch_time: "2026-12-04T16:59:59Z" },
      { employee_code: "23", punch_time: "2026-12-04T17:00:00Z" },
      { employee_code: "23", punch_time: "2026-12-05 17:00:00", direction: "out" },
      { employee_code: "23", punch_time: "2026-12-05 08:00:00", direction: "in" }
    ] })).resolves.toMatchObject({ inserted: 2, ignored: 2, failed: 0 });
    expect(prisma.attendanceRawLog.create).toHaveBeenCalledTimes(2);
    expect(prisma.attendanceRawLog.create.mock.calls[0][0].data.direction).toBe("in");
    expect(calc.recalculateForPunches.mock.calls[0][0]).toHaveLength(2);
  });
  it("rejects unknown types and invalid calendar dates", () => {
    expect(() => normalizeDeviceSettings({ machineType: "fake" })).toThrow();
    expect(() => normalizeDeviceSettings({ syncFromDate: "2026-02-30" })).toThrow();
    expect(normalizeDeviceSettings({ syncFromDate: null, locationName: " ", allowedPunches: "out" })).toEqual({ syncFromDate: null, locationName: null, allowedPunches: "out" });
  });
});

describe("AT-32 spreadsheet devices", () => {
  const setup = () => {
    const tx = { attendanceDevice: { create: jest.fn().mockResolvedValue({ id: "device", deviceId: "QA" }) }, auditLog: { create: jest.fn() } };
    const prisma = { userAccount: { findUnique: jest.fn().mockResolvedValue({ displayName: "QA Admin" }) }, $transaction: jest.fn(fn => fn(tx)), attendanceDevice: { findMany: jest.fn().mockResolvedValue([]) } };
    const registry = { registerImport: jest.fn(), registerExport: jest.fn() };
    return { handler: new DeviceTransferHandler(prisma as never, registry as never), prisma, tx, registry };
  };
  it("attributes unrecognized types to the machine column", async () => {
    const { handler } = setup();
    const [row] = await handler.validate([{ row: 2, values: { deviceId: "QA64", machineType: "QA_INVALID", syncFromDate: "2026-12-01" } }]);
    expect(row.errors).toContainEqual({ column: "machineType", message: "Loại máy không hợp lệ." });
  });
  it("accepts the second ZD type and Vietnamese dates from mapped spreadsheets", async () => {
    expect(normalizeDeviceSettings({ machineType: "zd_v2" })).toMatchObject({ machineType: "zd_v2" });
    const {handler}=setup();
    const result=await handler.validate([{row:5,values:{deviceId:"QA-DATE",machineType:"ZK Device",syncFromDate:"05/12/2026"}}]);
    expect(result[0]).toMatchObject({row:5,data:{syncFromDate:"2026-12-05",machineType:"zk"}});
    expect(result[0].errors).toBeUndefined();
  });
  it("AT-32 keeps the existing device and its credentials unchanged on duplicate import",async()=>{
    const {handler,tx,prisma}=setup();
    prisma.attendanceDevice.findMany.mockResolvedValue([{deviceId:"QA"}] as never);
    const checked=await handler.validate([{row:2,values:{deviceId:"NEW"}},{row:3,values:{deviceId:"QA"}}]);
    expect(checked[0].data?.deviceId).toBe("NEW");
    expect(checked[1].errors?.[0].message).toContain("đã tồn tại");
    await expect(handler.commit([{row:2,data:{deviceId:"QA",status:"inactive"}}],{accountId:"qa"} as never)).rejects.toThrow();
    expect(tx.attendanceDevice.create).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
  it("registers guarded transfer type, maps human labels and flags duplicate or invalid dates", async () => {
    const { handler, registry } = setup(); handler.onModuleInit();
    expect(registry.registerImport).toHaveBeenCalledWith(handler);
    expect(handler.permissionKeys).toEqual(["attendance.device.manage"]);
    const checked = await handler.validate([{ row: 2, values: { deviceId: "QA", machineType: "Ronald Jack Device", status: "Hoạt động", allowedPunches: "Chỉ checkout", syncFromDate: "2026-12-05" } }, { row: 3, values: { deviceId: "QA", syncFromDate: "2026-02-30" } }]);
    expect(checked[0].data).toMatchObject({ machineType: "ronald_jack", status: "active", allowedPunches: "out" });
    expect(checked[1].errors).toEqual(expect.arrayContaining([expect.objectContaining({ column: "deviceId" }), expect.objectContaining({ column: "syncFromDate" })]));
  });
  it("revalidates before atomic import and writes an audit record per device", async () => {
    const { handler, prisma, tx } = setup();
    await expect(handler.commit([{ row: 2, data: { deviceId: "QA", syncFromDate: "2026-02-30" } }], { accountId: "qa" } as never)).rejects.toThrow();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    await expect(handler.commit([{ row: 2, data: { deviceId: "QA", status: "inactive", allowedPunches: "both" } }], { accountId: "qa" } as never)).resolves.toEqual({ created: 1, updated: 0 });
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorAccountId: "qa", action: "attendance_device.create" }) }));
  });
  it("validates export parameters and keeps selected device ids constrained", async () => {
    const { handler, prisma } = setup();
    expect(handler.parseParams({ ids: '["device"]' })).toMatchObject({ ids: ["device"] });
    expect(() => handler.parseParams({ ids: 'bad' })).toThrow();
    expect(() => handler.parseParams({ status: 'fake' })).toThrow();
    await handler.rows({ ids: ["device"], kind: "hanet" });
    expect(prisma.attendanceDevice.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: { in: ["device"] }, AND: [{ machineType: "hanet" }] }) }));
  });
});

it("AT-32 normalizes only newly entered Ronald Jack locations, without changing a legacy identifier", () => {
  const previous = { machineType: "ronald_jack", storeCode: "HN1" };
  for (const storeCode of ["0032212", "32212QA"]) {
    expect(normalizeDeviceSettings({ storeCode }, previous)).toEqual({ storeCode: "32212" });
  }
  expect(normalizeDeviceSettings({ storeCode: "HN1" }, previous)).toEqual({ storeCode: "HN1" });
  expect(normalizeDeviceSettings({ machineType: "zk", storeCode: "HN1" })).toMatchObject({ storeCode: "HN1" });
  expect(normalizeDeviceSettings({ machineType: "ronald_jack", storeCode: "QA322212" })).toMatchObject({ storeCode: "0" });
});
