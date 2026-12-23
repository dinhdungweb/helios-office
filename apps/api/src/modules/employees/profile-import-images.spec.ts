import { Workbook } from "exceljs";
import { maxBytes } from "../../common/files/file-purposes";
import { readMappedSheet } from "../../common/import-export/spreadsheet";
import { imageFields, selectProfileImages } from "./profile-import-images";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { ConfigService } from "@nestjs/config";
const MB = 1024 * 1024;
const options = {
  fromRow: 2,
  toRow: 3,
  imageFields,
  mapping: [
    { field: "code", column: "A" },
    { field: "avatar", column: "JK" },
  ],
};
async function read(duplicate = false, bytes = Buffer.from("89504e470d0a1a0a", "hex")) {
  const book = new Workbook(),
    sheet = book.addWorksheet("Sheet1");
  sheet.getCell("A2").value = "QA";
  const id = book.addImage({ buffer: bytes as never, extension: "png" });
  for (const [col, row] of [[270, 1], [3, 1], [270, 3], ...(duplicate ? [[270, 1]] : [])])
    sheet.addImage(id, { tl: { col, row }, ext: { width: 40, height: 40 } });
  return readMappedSheet(Buffer.from(await book.xlsx.writeBuffer()), options);
}
describe("HR-42", () => {
  it("keeps independent limits for imports, documents, exports and pictures", () => {
    const limits = { document: 25, image: 10 };
    expect(maxBytes("import_file", limits)).toBe(100 * MB);
    expect(maxBytes("export_file", limits)).toBe(25 * MB);
    expect(maxBytes("employee_record_image", limits)).toBe(10 * MB);
    expect(maxBytes("employee_document", limits)).toBe(25 * MB);
  });
  it("selects only anchors in mapped columns and within the chosen rows", async () => {
    const rows = await read();
    expect(rows).toHaveLength(1);
    expect(rows[0].images).toHaveLength(1);
    expect(rows[0].images?.[0]).toMatchObject({ cell: "JK2", field: "avatar", mime: "image/png" });
    expect(rows[0].images?.[0]).not.toHaveProperty("buffer");
  });
  it("requires explicit consent for collisions", async () => {
    const [row] = await read(true);
    expect(() => selectProfileImages(row, false, 10 * MB)).toThrow(/JK2/);
    expect(selectProfileImages(row, true, 10 * MB)).toEqual({ accepted: [], skipped: ["avatar"] });
  });
  it("refuses conflicting source values, invalid image types and oversize pictures", async () => {
    const [row] = await read();
    expect(() => selectProfileImages(row, false, 7)).toThrow(/JK2/);
    row.values.avatar = "value";
    expect(() => selectProfileImages(row, false, 10 * MB)).toThrow(/cả ảnh/);
    const [invalid] = await read(false, Buffer.from("x"));
    expect(() => selectProfileImages(invalid, true, 10 * MB)).toThrow(/JPG/);
  });
  it("does not finalize missing or reordered parts", async () => {
    const service = new ObjectStorageService(new ConfigService());
    const send = jest
      .fn()
      .mockResolvedValueOnce({ Parts: [{ PartNumber: 2, Size: 8 * MB, ETag: "A" }] })
      .mockResolvedValueOnce({ Parts: [] });
    Object.assign(service, { internal: { send } });
    await expect(service.finishSpreadsheet("key", "upload", 8 * MB)).rejects.toThrow(/chưa đủ/);
    await expect(service.finishSpreadsheet("key", "upload", 1)).rejects.toThrow(/chưa đủ/);
    expect(send).toHaveBeenCalledTimes(2);
  });
});
