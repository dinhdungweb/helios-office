import * as ExcelJS from "exceljs";
import { DEFAULT_DEVICE_IMPORT_MAPPING, excelColumn } from "./attendance-device-import-format";
import { deviceImportTemplate, mapDeviceWorkbook } from "./attendance-device-workbook";
async function workbook(rows: unknown[][]) { const book = new ExcelJS.Workbook(); const sheet = book.addWorksheet("Data"); rows.forEach(row => sheet.addRow(row)); return await book.xlsx.writeBuffer() as unknown as ArrayBuffer; }
describe("AT-32 mapped device imports",()=>{
  it("maps arbitrary columns and limits rows while preserving source row numbers",async()=>{
    const data=await workbook([["ignored"],["skip"],["ZK Device","05/12/2026","QA-IMPORT","Office","QA"],["ZK Device","05/12/2026","EXCLUDE","Office","QA"]]);
    const output=await mapDeviceWorkbook(data,DEFAULT_DEVICE_IMPORT_MAPPING,3,3);const book=new ExcelJS.Workbook();await book.xlsx.load(output as unknown as ArrayBuffer);const sheet=book.worksheets[0];
    expect(sheet.rowCount).toBe(3);expect(sheet.getRow(1).getCell(1).value).toBe("Loại máy");expect(sheet.getRow(2).getCell(3).value).toBeNull();expect(sheet.getRow(3).getCell(3).value).toBe("QA-IMPORT");
    const swapped=DEFAULT_DEVICE_IMPORT_MAPPING.map(m=>({...m,column:m.field==="deviceId"?"A":m.field==="machineType"?"C":m.column}));
    const reordered=new ExcelJS.Workbook();await reordered.xlsx.load(await mapDeviceWorkbook(data,swapped,3,3) as unknown as ArrayBuffer);expect(reordered.worksheets[0].getRow(3).getCell(3).value).toBe("ZK Device");
  });
  it("rejects duplicate/unknown mappings, missing required fields and oversized/reversed ranges",async()=>{
    const bytes=await workbook([["header"],["ZK Device","05/12/2026","QA","Office","QA"]]);
    await expect(mapDeviceWorkbook(bytes,[...DEFAULT_DEVICE_IMPORT_MAPPING,DEFAULT_DEVICE_IMPORT_MAPPING[0]],2)).rejects.toThrow("một lần");
    await expect(mapDeviceWorkbook(bytes,[{field:"__proto__",column:"A"}],2)).rejects.toThrow("không hợp lệ");
    await expect(mapDeviceWorkbook(bytes,DEFAULT_DEVICE_IMPORT_MAPPING.slice(1),2)).rejects.toThrow("Loại máy");
    await expect(mapDeviceWorkbook(bytes,DEFAULT_DEVICE_IMPORT_MAPPING,3,2)).rejects.toThrow("Khoảng hàng");
    await expect(mapDeviceWorkbook(bytes,DEFAULT_DEVICE_IMPORT_MAPPING,1)).rejects.toThrow("Khoảng hàng");
    const big=new ExcelJS.Workbook();const sheet=big.addWorksheet("Data");sheet.getCell("A5002").value="QA";
    await expect(mapDeviceWorkbook(await big.xlsx.writeBuffer() as unknown as ArrayBuffer,DEFAULT_DEVICE_IMPORT_MAPPING,2)).rejects.toThrow("5.000");
  });
  it("copies cached formula values, dates and rich text without formula/link execution",async()=>{
    const bytes=await workbook([["header"],[{formula:'HYPERLINK("https://invalid.example")',result:"ZK Device"},new Date("2026-12-05T00:00:00Z"),{richText:[{text:"QA-"},{text:"RICH"}]},"Office","QA"]]);
    const output=new ExcelJS.Workbook();await output.xlsx.load(await mapDeviceWorkbook(bytes,DEFAULT_DEVICE_IMPORT_MAPPING,2) as unknown as ArrayBuffer);
    expect(output.worksheets[0].getCell("A2").value).toBe("ZK Device");expect(output.worksheets[0].getCell("B2").value).toEqual(new Date("2026-12-05T00:00:00Z"));expect(output.worksheets[0].getCell("C2").value).toBe("QA-RICH");
  });
  it("generates the five-column Trial template and Excel column letters",async()=>{
    const book=new ExcelJS.Workbook();await book.xlsx.load(await deviceImportTemplate() as unknown as ArrayBuffer);
    expect(book.worksheets[0].getRow(1).values).toEqual([undefined,"Loại máy","Tải từ ngày","Mã máy","Tên địa điểm","Mã địa điểm"]);
    expect(book.worksheets[0].name).toBe("Sheet1");
    expect(book.worksheets[0].columns.map(c=>c.width)).toEqual([9.6,13.2,7.2,14.4,13.2]);
    expect([0,25,26,51,119].map(excelColumn)).toEqual(["A","Z","AA","AZ","DP"]);
  });
});
