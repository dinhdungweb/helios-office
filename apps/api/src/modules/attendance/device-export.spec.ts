import { DeviceTransferHandler } from "./device-transfer.handler";
import { AttendanceDevicesService } from "./attendance-devices.service";
import { deviceExportFields } from "./device-export";
import { writeWorkbook } from "../../common/import-export/spreadsheet";
import { Workbook } from "exceljs";

it("limits device export to a unique public field list", () => {
  expect(deviceExportFields(undefined)).toHaveLength(16);
  for (const v of [
    "oops",
    [],
    ["creator", "creator"],
    ["connectorConfigEncrypted"],
    ["__proto__"],
    ["note"],
    ["bad"],
  ])
    expect(() => deviceExportFields(v)).toThrow();
});
it("AT-32 filters and exports the sync state independently of activation", async () => {
  const prisma = {
    attendanceDevice: { findMany: async () => [
      {deviceId:"pending", status:"inactive", lastSyncAt:null},
      {deviceId:"uploaded", status:"inactive", lastSyncAt:new Date("2026-12-15T07:10:00Z")},
    ] },
    $queryRaw: async () => [],
  };
  const handler = new DeviceTransferHandler(prisma as never, {} as never);
  for (const [state, code, label] of [
    ["syncing","pending","Đang đồng bộ"], ["synced","uploaded","Đã đồng bộ"],
  ]) {
    const filter = JSON.stringify([[{field:"connection",op:"in",value:[state]}]]);
    const rows = await handler.rows({filter, fields:["code","connection","status"]});
    expect(rows).toMatchObject([{code, connection:label, status:"Tạm dừng"}]);
  }
});

it("writes requested columns in order and scopes employee names to the export creator", async () => {
  const prisma = {
    attendanceDevice: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          {
            id: "d",
            deviceId: "QA",
            status: "inactive",
            machineType: "zk",
            connectorConfigEncrypted: "private",
          },
        ]),
    },
    $queryRaw: jest
      .fn()
      .mockResolvedValue([{ deviceId: "QA", employees: ["e1", "e2"], logs: 5n, people: 2n }]),
    employee: { findMany: jest.fn().mockResolvedValue([{ id: "e1", code: "QA1", fullName: "Test" }]) },
  };
  const handler = new DeviceTransferHandler(prisma as never, {} as never);
  const params = handler.parseParams({ ids: '["d"]', fields: '["employees","code","logs"]' });
  const sheets = await handler.sheets(params, {
    accountId: "a",
    employeeId: null,
    scope: { level: "self", employeeIds: ["e1"], departmentIds: [] },
  });
  expect(prisma.employee.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { AND: [{ OR: [{ id: { in: ["e1"] } }] }, { id: { in: ["e1", "e2"] } }] },
    }),
  );
  expect(sheets[0].rows).toEqual([{ employees: "QA1 - Test", code: "QA", logs: 5 }]);
  const wb = new Workbook();
  await wb.xlsx.load(Uint8Array.from(await writeWorkbook(sheets)).buffer);
  expect(wb.worksheets[0].name).toBe("Sheet1");
  expect(wb.worksheets[0].getRow(1).values).toEqual([undefined, "Nhân sự", "Mã máy", "Số log"]);
  expect(wb.worksheets[0].getCell("B2").value).toBe("QA");
  expect(wb.worksheets[0].columns.map(c => c.width)).toEqual([14, 10, 10]);
  expect(wb.worksheets[0].getCell("A2").font).toMatchObject({ name: "Arial", size: 11 });
  expect(wb.worksheets[0].getCell("A2").alignment.wrapText).toBe(true);
});
it("AT-32 keeps zero numeric counts in Hanet exports while the board shows empty markers", async () => {
  const prisma = {
    attendanceDevice:{findMany:jest.fn().mockResolvedValue([{deviceId:"QA-HANET",machineType:"hanet",status:"active",allowedPunches:"both"}])},
    $queryRaw:async()=>[],
  };
  const handler = new DeviceTransferHandler(prisma as never, {} as never);
  const rows = await handler.rows({kind:"hanet"});
  expect(prisma.attendanceDevice.findMany.mock.calls[0][0].where.AND).toContainEqual({machineType:"hanet"});
  expect(rows).toMatchObject([{name:"Hanet",logs:0,people:0,status:"Hoạt động",allow:"Checkin/Checkout"}]);
});
it("exports the location label as displayed on the Trial machine list", async () => {
  const prisma = {
    attendanceDevice:{findMany:async()=>[
      {deviceId:"QAAT321512",storeCode:"321512",locationName:"QA AT32 1512"},
      {deviceId:"QA2",storeCode:"B",workplace:{name:"Kho"}},
      {deviceId:"QA3",storeCode:"C"},
    ]},
    $queryRaw:async()=>[],
  };
  const handler = new DeviceTransferHandler(prisma as never, {} as never);
  const rows=await handler.rows({fields:["location"]});
  expect(rows.map(row=>row.location)).toEqual(["321512 - QA AT32 1512","B - Kho","C"]);
});
it("preserves the requested order for machine rows returned in a different database order", async () => {
  const prisma = {
    attendanceDevice: { findMany: async () => [{id: "b", deviceId: "MIX"}, {id: "a", deviceId: "IMP"}] },
    $queryRaw: async () => [],
  };
  const handler = new DeviceTransferHandler(prisma as never, {} as never);
  const rows = await handler.rows({ ids: ["a", "b"], fields: ["code"] });
  expect(rows.map(row => row.code)).toEqual(["IMP", "MIX"]);
});
it("limits history to device exports requested by this account", async () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const service = new AttendanceDevicesService(
    { exportJob: { findMany } } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  await service.exportHistory({} as never);
  expect(findMany).not.toHaveBeenCalled();
  await service.exportHistory({ account: { id: "me" } } as never);
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({ where: { createdById: "me", type: "attendance-devices" } }),
  );
});

it("AT-32 retains the visible grouping, numeric order and accent-insensitive search above 500 devices", async () => {
  const devices = Array.from({ length: 502 }, (_, i) => ({
    deviceId: "M" + i, status: i % 2 ? "inactive" : "active", machineType: "other",
    deviceName: i === 501 ? "Kho" : "Văn phòng", createdAt: new Date("2026-01-01"),
  }));
  const handler = new DeviceTransferHandler({
    attendanceDevice: { findMany: async () => devices }, $queryRaw: async () => [],
  } as never, {} as never);
  const params = handler.parseParams({ sort: "code", order: "desc", group: "status", q: "van phong", fields: ["code","name"] });
  const [sheet] = await handler.sheets(params, {} as never);
  expect(sheet.rows).toHaveLength(501);
  expect(sheet.rows[0]).toEqual({code:"M500", name:"Văn phòng"});
  expect(sheet.rows[250].code).toBe("M0");
  expect(sheet.rows[251].code).toBe("M499");
  expect(sheet.rows.at(-1)?.code).toBe("M1");
  for (const invalid of [{sort:"constructor"}, {order:"bad"}, {group:"apiKey"}]) {
    expect(() => handler.parseParams(invalid)).toThrow();
  }
});

it("AT-32 keeps multi-page selection bounded independently of unselected export", () => {
  const handler = new DeviceTransferHandler({} as never, {} as never);
  const ids = Array.from({length: 2000}, (_, i) => "id" + i);
  expect(handler.parseParams({ids:JSON.stringify(ids)}).ids).toEqual(ids);
  expect(() => handler.parseParams({ids:[...ids, "overflow"]})).toThrow();
});

it("AT-32 Trial 2387 matches the six selected columns including numeric location and zero counts", async () => {
  const prisma = {
    attendanceDevice: { findMany: jest.fn().mockResolvedValueOnce([]) },
    $queryRaw: async () => [],
  };
  const handler = new DeviceTransferHandler(prisma as never, {} as never);
  const [preview] = await handler.validate([{ row: 2, values: {
    deviceId: "QAAT322212", machineType: "Ronald Jack Device", locationName: "QA Máy thử 2212",
    storeCode: "QA322212", allowedPunches: "Checkin/Checkout", status: "Tạm dừng",
  } }]);
  expect(preview.data).toMatchObject({ storeCode: "0", deviceId: "QAAT322212" });
  prisma.attendanceDevice.findMany.mockResolvedValue([preview.data]);
  const sheets = await handler.sheets({ fields: ["code", "logs", "people", "place", "location", "allow"] },
    { accountId: "qa", employeeId: null, scope: { level: "company" } });
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(await writeWorkbook(sheets)).buffer);
  const sheet = book.worksheets[0];
  expect(sheet.getRow(1).values).toEqual([undefined, "Mã máy", "Số log", "Số nhân sự", "Tên địa điểm", "Mã địa điểm", "Cho phép"]);
  expect(sheet.getRow(2).values).toEqual([undefined, "QAAT322212", 0, 0, "QA Máy thử 2212", "0 - QA Máy thử 2212", "Checkin/Checkout"]);
});
