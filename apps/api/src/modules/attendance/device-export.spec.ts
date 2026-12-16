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
