import { Workbook } from "exceljs";
import { deviceImports, hideDeviceImports } from "./device-import-history";
import { writeSheet, readSheet } from "../../common/import-export/spreadsheet";
const actor = { account: { id: "owner" } } as never;
const file = {
  ownerId: "owner",
  purpose: "import_file",
  status: "ready",
  objectKey: "source",
};
describe("AT-32 device imports", () => {
  it("restricts job list, details and underlying file to the requester", async () => {
    const findMany = jest.fn(),
      findFirst = jest
        .fn()
        .mockResolvedValue({ file: { ...file, ownerId: "other" } }),
      get = jest.fn();
    const db = { auditLog: { findMany: async () => [] }, importJob: { findMany, findFirst } } as never;
    await deviceImports(db, { get } as never, actor);
    const where = { type: "attendance-devices", createdById: "owner" };
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    await expect(
      deviceImports(db, { get } as never, actor, "j", true),
    ).rejects.toMatchObject({ status: 404 });
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ...where, id: "j" } }),
    );
    expect(get).not.toHaveBeenCalled();
  });
  it("hides only completed jobs of the requesting owner, without deleting data", async () => {
    const auditLog = { count: jest.fn().mockResolvedValue(0), createMany: jest.fn(), findMany: jest.fn().mockResolvedValue([{ entityId: "j" }]) };
    const importJob = { count: jest.fn().mockResolvedValueOnce(0).mockResolvedValue(1), findMany: jest.fn() };
    const db = { auditLog, importJob, $transaction: (f: (client:unknown)=>unknown) => f({auditLog, importJob}) } as never;
    await expect(hideDeviceImports(db,actor,["foreign"])).rejects.toMatchObject({status:404});
    await expect(hideDeviceImports(db,actor,["j","j"])).rejects.toMatchObject({status:400});
    expect(auditLog.createMany).not.toHaveBeenCalled();
    await hideDeviceImports(db,actor,["j"]);
    expect(importJob.count).toHaveBeenLastCalledWith({where:{type:"attendance-devices",createdById:"owner",id:{in:["j"]},status:{notIn:["validating","committing"]}}});
    expect(auditLog.createMany).toHaveBeenCalledTimes(1);
    await deviceImports(db,{} as never,actor);
    expect(importJob.findMany.mock.calls[0][0].where.id).toEqual({notIn:["j"]});
    await expect(deviceImports(db,{} as never,actor,"j")).rejects.toMatchObject({status:404});
  });
  it("exports only rejected rows and all their issues", async () => {
    const cols = [{ header: "Mã máy", key: "deviceId" }];
    const bytes = await writeSheet("QA", cols, [
      { deviceId: "new" },
      { deviceId: "old" },
    ]);
    const db = {
      auditLog: { findMany: async () => [] },
      importJob: {
        findFirst: async () => ({
          file,
          totalRows: 2,
          errors: [
            { row: 3, message: "A" },
            { row: 3, message: "B" },
          ],
        }),
      },
    } as never;
    const result = (await deviceImports(
      db,
      { get: async () => bytes } as never,
      actor,
      "j",
      true,
    )) as { base64: string };
    const sheet = await readSheet(Buffer.from(result.base64, "base64"), [
      ...cols,
      { header: "Lỗi", key: "issue" },
    ]);
    expect(sheet.rows.map((r) => r.values)).toEqual([
      { deviceId: "old", issue: "A\nB" },
    ]);
  });
});

it.each(["machineType", "syncFromDate"])("AT-32 shows the rejected type and keeps the source text (%s)", async column => {
  const cols = [{header: "Loại máy", key: "machineType"}, {header: "Tải từ ngày", key: "syncFromDate"}];
  const values = {machineType: "QA_INVALID", syncFromDate: "2026-12-01"};
  const bytes = await writeSheet("QA", cols, [values, {...values, machineType: "ZK Device"}]);
  const db = {
    auditLog: {findMany: async () => []},
    importJob: {findFirst: async () => ({file, totalRows: 2,
      errors: [{row: 2, column, message: "Loại máy không hợp lệ."}]})},
  } as never;
  const storage = {get: async () => bytes} as never;
  expect(await deviceImports(db, storage, actor, "job")).toMatchObject({
    rows: [{unrecognizedType: true, values}, {unrecognizedType: false}],
  });
  const output = await deviceImports(db, storage, actor, "job", true) as {base64: string};
  const workbook = new Workbook();
  await workbook.xlsx.load(Uint8Array.from(Buffer.from(output.base64, "base64")).buffer);
  const tab = workbook.getWorksheet("Sheet1")!;
  expect(tab.getCell("A1").font).toMatchObject({ name: "Calibri", size: 12, bold: true });
  expect(tab.getColumn(1).width).toBeUndefined();
  const sheet = await readSheet(Buffer.from(output.base64, "base64"), [...cols, {header:"Lỗi", key:"issue"}]);
  expect(sheet.rows.map(r => r.values)).toEqual([{...values, issue: "Loại máy chưa nhập"}]);
});
