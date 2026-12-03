import * as ExcelJS from "exceljs";
import type { PayrollWorkbookDto } from "./payroll-workbook.dto";
import { parsePayrollWorkbook } from "./payroll-workbook";

const settings: PayrollWorkbookDto = {
  name: "Bảng kiểm thử", month: "2026-12", kind: "primary",
  headerRow: 2, firstRow: 3, lastRow: 6, codeColumn: "B", nameColumn: "A", amountColumn: "C"
};

async function workbook() {
  const excel = new ExcelJS.Workbook();
  const sheet = excel.addWorksheet("Bảng lương");
  sheet.addRow(["Thông tin"]);
  sheet.addRow(["Họ tên", "Mã nhân sự", "Tổng tiền", "Phụ cấp"]);
  sheet.addRow(["Nhân sự 1", "qa001", "1.234.567,8912", "0"]);
  sheet.addRow(["Nhân sự 2", "QA002", { formula: "-42.5", result: -42.5 }, "Ăn trưa"]);
  sheet.addRow(["Nhân sự 3", "QA003", 0]);
  sheet.addRow(["Nhân sự bị lặp", "qa001", 5]);
  sheet.addRow(["Ngoài khoảng nhập", "QA004", 9]);
  return Buffer.from(await excel.xlsx.writeBuffer());
}

it("uses the configured range, preserves exact amounts and extra columns, and detects duplicate codes", async () => {
  const result = await parsePayrollWorkbook(await workbook(), settings);
  expect(result.rows.map(({ code, gross, net }) => [code, gross, net])).toEqual([
    ["QA001", null, "1234567.8912"], ["QA002", null, "-42.5"], ["QA003", null, "0"]
  ]);
  expect(result.rows[0].data).toEqual({ excel_4: "0" });
  expect(result.issues).toEqual([{ row: 6, message: "Mã nhân sự trùng trong tệp." }]);
  expect(result.columns).toEqual([{ key: "excel_4", label: "Phụ cấp" }]);
});

it("rejects a duplicated mapping even when both columns are present", async () => {
  await expect(parsePayrollWorkbook(await workbook(), { ...settings, grossColumn: "C" }))
    .rejects.toThrow("Mỗi trường cần một cột riêng có tiêu đề trong tệp.");
});
