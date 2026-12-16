import { writeSheet } from "../../common/import-export/spreadsheet";
import { INPUT } from "./leave-report-transfer.handler";
import { leaveImportDetail } from "./leave-import-detail";

describe("leave balance import detail", () => {
  const actor = { account: { id: "user" } } as never;
  const file = {
    ownerId: "user",
    purpose: "import_file",
    status: "ready",
    objectKey: "private",
  };
  const job = {
    createdById: "user",
    file,
    totalRows: 2,
    errors: [{ row: 3, message: "Không có nhân sự" }],
  };
  it("reads the mapped workbook, keeps zeroes and reports source row errors", async () => {
    const findFirst = jest.fn().mockResolvedValue(job);
    const bytes = await writeSheet("QA", INPUT, [
      { code: "A", annual: 0, date: "2026-12-01" },
      { code: "B", annual: 1.25, date: "2026-12-03" },
    ]);
    const result = await leaveImportDetail(
      { importJob: { findFirst } } as never,
      { get: async () => bytes } as never,
      actor,
      "id",
    );
    expect(findFirst.mock.calls[0][0].where).toEqual({
      createdById: "user",
      type: "leave-report",
      id: "id",
    });
    expect(result.fields.map((f) => f.label)).toEqual([
      "Mã NS",
      "Phép năm",
      "Từ ngày",
    ]);
    expect(result.rows).toEqual([
      { row: 2, issues: [], cells: ["A", "0", "01/12/2026"] },
      {
        row: 3,
        issues: ["Không có nhân sự"],
        cells: ["B", "1.25", "03/12/2026"],
      },
    ]);
    expect(result).not.toHaveProperty("file");
  });
  it.each([
    null,
    { ...job, file: { ...file, ownerId: "another" } },
    { ...job, file: { ...file, purpose: "export" } },
  ])("blocks missing or foreign source files", async (value) => {
    const get = jest.fn();
    await expect(
      leaveImportDetail(
        { importJob: { findFirst: async () => value } } as never,
        { get } as never,
        actor,
        "id",
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(get).not.toHaveBeenCalled();
  });
});
