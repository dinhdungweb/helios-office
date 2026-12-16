import * as ExcelJS from "exceljs";
import { writeWorkbook } from "../../common/import-export/spreadsheet";
import { LeaveReportExportHandler } from "./leave-report-transfer.handler";
it.each([undefined, 12])(
  "AT-34 Trial 13165, monthly/annual grouped headers and numeric amounts (%s)",
  async (month) => {
    const group = { total: 2, used: 0, expired: 1, closing: 1 },
      empty = { total: 0, used: 0, expired: 0, closing: 0 };
    const load = jest
      .fn()
      .mockResolvedValue([
        {
          employee: {
            code: "QA",
            fullName: "Test",
            department: { name: "QA" },
            position: { name: "Dev" },
          },
          remaining: 1,
          total: group,
          seniority: group,
          annual: empty,
          carryover: empty,
          advance: 0,
        },
      ]);
    const exporter = new LeaveReportExportHandler(
      {} as never,
      { load } as never,
    );
    const p = { year: 2026, month };
    const bytes = await writeWorkbook(
      await exporter.sheets(p, { scope: {} } as never),
    );
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bytes as never);
    const sheet = wb.worksheets[0];
    expect(sheet.columnCount).toBe(22);
    expect(sheet.getColumn(6).width).toBe(10.8);
    expect(sheet.getColumn(15).width).toBe(16.8);
    expect(sheet.getCell("O1").font).toMatchObject({ name: "Arial", size: 11, bold: true });
    expect(sheet.getCell("F3").border.left?.style).toBe("thin");
    expect(sheet.getCell("F3").alignment.horizontal).toBe("left");
    expect(sheet.rowCount).toBe(3);
    expect(sheet.model.merges).toHaveLength(10);
    expect(sheet.getCell("O1").value).toBe("Phép thâm niên");
    expect(sheet.getCell("F2").value).toBe("Tổng");
    expect((sheet.getRow(3).values as unknown[]).slice(1)).toEqual([
      "QA",
      "Test",
      "Dev",
      "QA",
      1,
      2,
      0,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      2,
      0,
      1,
      1,
      0,
      0,
      0,
      0,
    ]);
    expect(exporter.fileName(p)).toBe(
      "Furlough-List-[" + (month ? "12-" : "") + "2026].xlsx",
    );
  },
);
