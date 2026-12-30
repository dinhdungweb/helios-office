import type { ProfileMenuEmployee } from "./admin-profile-menu";

// Explicit field list. Do not serialize arbitrary profile fields or the linked account.
export async function profileWorkbook(emp: ProfileMenuEmployee, workOnly = false) {
  const ExcelJS = await import("exceljs");
  const book = new (ExcelJS.default ?? ExcelJS).Workbook();
  const sheet = book.addWorksheet(workOnly ? "Tóm tắt công việc" : "Thông tin nhân sự", {
    pageSetup: { paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 1 },
  });
  sheet.columns = [{ width: 32 }, { width: 52 }];
  sheet.mergeCells("A1:B1");
  const header = sheet.getCell("A1");
  header.value = sheet.name.toLocaleUpperCase("vi-VN");
  header.font = { name: "Arial", bold: true, size: 14, color: { argb: "FFFFFFFF" } };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF25384B" } };
  header.alignment = { vertical: "middle", horizontal: "center" };
  sheet.getRow(1).height = 36;
  const rows = [
    ["Mã NS", emp.code],
    ["Họ và tên", emp.fullName],
    ["Phòng ban", emp.department],
    ["Vị trí", emp.positionName],
    ["Chức danh", emp.jobTitleName],
    ["Quản lý trực tiếp", emp.managerName],
    ["Ngày vào làm", emp.startDate?.slice(0, 10).split("-").reverse().join("/")],
  ];
  if (!workOnly) rows.push(["Email công việc", emp.workEmail], ["Điện thoại", emp.workPhone]);
  for (const [label, value] of rows) {
    const row = sheet.addRow([label, value == null ? "" : String(value)]);
    row.height = 25;
    row.alignment = { vertical: "middle", horizontal: "left", indent: 1, wrapText: true };
    row.font = { name: "Arial", size: 11, color: { argb: "FF1C2936" } };
    row.getCell(1).font = { ...row.font, bold: true };
    row.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF4FA" } };
    row.getCell(2).numFmt = "@";
    row.border = { bottom: { style: "thin", color: { argb: "FFE3E9F0" } } };
  }
  return new Uint8Array(await book.xlsx.writeBuffer());
}
export async function saveProfile(emp: ProfileMenuEmployee, workOnly = false) {
  const bytes = await profileWorkbook(emp, workOnly);
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = (workOnly ? "Cong-viec-" : "Ho-so-") + emp.code.replace(/[^\p{L}\p{N}_.-]/gu, "_") + ".xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
