import { deviceImports } from "./device-import-history";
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
    const db = { importJob: { findMany, findFirst } } as never;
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
  it("exports only rejected rows and all their issues", async () => {
    const cols = [{ header: "Mã máy", key: "deviceId" }];
    const bytes = await writeSheet("QA", cols, [
      { deviceId: "new" },
      { deviceId: "old" },
    ]);
    const db = {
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
