import * as ExcelJS from "exceljs";
import { PayrollDecimal } from "./payroll-expression";
import type { payrollTaxFigures } from "./payroll-tax";

type Decimal = InstanceType<typeof PayrollDecimal>;
type Figures = ReturnType<typeof payrollTaxFigures>;
type Line = [number: string, label: string, code: string, unit: "Người" | "VNĐ", value: number, bold?: boolean];
export type PayrollTaxFormInput = { annual: boolean; period: string; company: string; taxCode: string; signedOn: string; rows: Figures[] };

const total = (rows: Figures[], read: (row: Figures) => string | undefined) =>
  rows.reduce<Decimal>((sum, row) => sum.plus(read(row) ?? 0), new PayrollDecimal(0)).toDecimalPlaces(0);
const isPositive = (value: string | undefined) => new PayrollDecimal(value ?? 0).gt(0);
const insurance = "bảo hiểm nhân thọ, bảo hiểm không bắt buộc khác của doanh nghiệp bảo hiểm không thành lập tại Việt Nam cho người lao động";

// Like 1Office, everyone counts as a resident with a labour contract who lets the company settle their tax: neither product records otherwise.
export function payrollTaxFormLines({ annual, rows }: Pick<PayrollTaxFormInput, "annual" | "rows">) {
  const withheldFrom = rows.filter((row) => isPositive(row.tax));
  const taxable = total(rows, (row) => row.taxable).toNumber(), withheld = total(rows, (row) => row.tax);
  const taxed = total(withheldFrom, (row) => row.taxable).toNumber();
  // The two forms number the same lines differently, so the codes follow from the first one.
  let code = 16;
  const at = (step = 0) => `[${code + step}]`;
  const lines: Line[] = [];
  const add = (number: string, label: string, unit: Line[3], value: number, bold = false) => { lines.push([number, label, at(), unit, value, bold]); code += 1; };
  const split = (number: string, label: string, unit: Line[3], value: number) => {
    add(number, `${label} ${at()}=${at(1)}+${at(2)}`, unit, value, true);
    add(`${number}.1`, "Cá nhân cư trú", unit, value);
    add(`${number}.2`, "Cá nhân không cư trú", unit, 0);
  };
  add("1", "Tổng số người lao động:", "Người", rows.length, true);
  add("", "Trong đó: Cá nhân cư trú có hợp đồng lao động", "Người", rows.length, true);
  split("2", "Tổng số cá nhân đã khấu trừ thuế", "Người", withheldFrom.length);
  if (annual) {
    add("3", "Tổng số cá nhân thuộc diện được miễn, giảm thuế theo Hiệp định tránh đánh thuế hai lần", "Người", 0, true);
    add("4", "Tổng số cá nhân giảm trừ gia cảnh", "Người", rows.filter((row) => isPositive(row.dependents)).length, true);
  }
  const next = annual ? 5 : 3;
  split(String(next), "Tổng thu nhập chịu thuế trả cho cá nhân", "VNĐ", taxable);
  add(`${next}.3`, `Trong đó: Tổng thu nhập chịu thuế từ tiền phí mua ${insurance}`, "VNĐ", 0);
  add(String(next + 1), "Trong đó tổng thu nhập chịu thuế được miễn theo quy định của Hợp đồng dầu khí", "VNĐ", 0, true);
  split(String(next + 2), "Tổng thu nhập chịu thuế trả cho cá nhân thuộc diện phải khấu trừ thuế", "VNĐ", taxed);
  split(String(next + 3), "Tổng số thuế thu nhập cá nhân đã khấu trừ", "VNĐ", withheld.toNumber());
  add(`${next + 3}.3`, `Trong đó: Tổng số thuế thu nhập cá nhân đã khấu trừ trên tiền phí mua ${insurance}`, "VNĐ", 0);
  if (!annual) return { lines, settlement: [] };

  const due = total(rows, (row) => row.due);
  const waived = total(rows.filter((row) => isPositive(row.remaining) && new PayrollDecimal(row.remaining!).lte(50_000)), (row) => row.remaining);
  const balance = due.minus(withheld).minus(waived);
  const settlement: Line[] = [
    ["1", "Tổng số cá nhân uỷ quyền cho tổ chức, cá nhân trả thu nhập quyết toán thay", "[35]", "Người", rows.length],
    ["2", "Tổng số thuế thu nhập cá nhân đã khấu trừ", "[36]", "VNĐ", withheld.toNumber()],
    ["", "Trong đó: Số thuế thu nhập cá nhân đã khấu trừ tại tổ chức trước khi điều chuyển (trường hợp có đánh dấu vào chỉ tiêu [04])", "[37]", "VNĐ", 0],
    ["3", "Tổng số thuế thu nhập cá nhân phải nộp", "[38]", "VNĐ", due.toNumber()],
    ["4", "Tổng số thuế thu nhập cá nhân được miễn do cá nhân có số thuế còn phải nộp sau ủy quyền quyết toán từ 50.000 đồng trở xuống", "[39]", "VNĐ", waived.toNumber()],
    ["5", "Tổng số thuế thu nhập cá nhân còn phải nộp \n[40] = ([38] – [36] – [39]) >0", "[40]", "VNĐ", PayrollDecimal.max(0, balance).toNumber()],
    ["6", "Tổng số thuế thu nhập cá nhân đã nộp thừa \n[41] = ([38] – [36] – [39]) <0", "[41]", "VNĐ", PayrollDecimal.max(0, balance.negated()).toNumber()]
  ];
  return { lines, settlement };
}

const navy = { argb: "FF000080" };
const thick = { style: "medium" } as const;
const box = { left: thick, right: thick, top: thick, bottom: thick };
const fill = (argb: string) => ({ type: "pattern", pattern: "solid", fgColor: { argb } }) as const;

// "Biểu mẫu": form 05/KK-TNCN for months and quarters, 05/QTT-TNCN for a year.
export async function writePayrollTaxForm(input: PayrollTaxFormInput) {
  const { annual, period, company, taxCode, signedOn } = input;
  const { lines, settlement } = payrollTaxFormLines(input);
  const book = new ExcelJS.Workbook();
  book.creator = "Helios Office";
  const sheet = book.addWorksheet("Sheet1", { views: [{ showGridLines: false }], pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  // A margin, STT, label (two columns for the header fields), code, unit, value.
  sheet.columns = [2.8, 6, 24, 42, 10, 12, 30].map((width) => ({ width }));
  let row = 0;

  function put(column: string, value: ExcelJS.CellValue, style: Partial<ExcelJS.Style> & { bold?: boolean; italic?: boolean; size?: number } = {}) {
    const { bold, italic, size = 8, ...rest } = style;
    const cell = sheet.getCell(`${column}${row}`);
    cell.value = value;
    cell.font = { name: "Tahoma", size, color: navy, bold, italic };
    cell.alignment = { vertical: "middle", wrapText: true, ...rest.alignment };
    if (rest.border) cell.border = rest.border;
    if (rest.fill) cell.fill = rest.fill;
    if (rest.numFmt) cell.numFmt = rest.numFmt;
  }
  function line(height = 15) {
    row += 1;
    sheet.getRow(row).height = height;
    for (const column of "ABCDEFG") sheet.getCell(`${column}${row}`).fill = fill("FFF0F0F0");
  }
  const center = { alignment: { horizontal: "center" } } as const;
  function wide(value: string, height: number, style: Parameters<typeof put>[2]) {
    line(height);
    sheet.mergeCells(`B${row}:G${row}`);
    put("B", value, { ...center, ...style });
  }
  function field(code: string, label: string, value: string) {
    line();
    sheet.mergeCells(`D${row}:G${row}`);
    put("B", code, { bold: true, ...center });
    put("C", label, { bold: true });
    put("D", value, { bold: true });
  }
  function table(rows: Line[]) {
    line(18);
    sheet.mergeCells(`B${row}:G${row}`);
    put("B", "Đơn vị tiền: Đồng Việt Nam", { italic: true, alignment: { horizontal: "right" } });
    line(20);
    sheet.mergeCells(`C${row}:D${row}`);
    for (const [column, title] of [["B", "STT"], ["C", "Chỉ tiêu"], ["E", "Mã chỉ tiêu"], ["F", "Đơn vị tính"], ["G", "Số người/Số tiền"]]) {
      put(column, title, { bold: true, ...center, border: box, fill: fill("FFD7D7D7") });
    }
    for (const [number, label, code, unit, value, bold] of rows) {
      line(label.includes("\n") ? 26 : label.length > 180 ? 36 : label.length > 85 ? 26 : 16);
      const cell = { border: box, fill: fill("FFEAF3FA") };
      // A line without a number belongs to the line above.
      if (number) put("B", number, { bold, ...center, ...cell });
      else sheet.mergeCells(`B${row - 1}:B${row}`);
      sheet.mergeCells(`C${row}:D${row}`);
      put("C", label, { bold, ...cell });
      put("E", code, { bold: true, ...center, ...cell });
      put("F", unit, { ...center, ...cell });
      put("G", value, { bold, alignment: { horizontal: "right" }, numFmt: "#,##0", ...cell });
    }
  }

  wide(`TỜ KHAI ${annual ? "QUYẾT TOÁN " : ""}THUẾ THU NHẬP CÁ NHÂN - MẪU 05/${annual ? "QTT" : "KK"}-TNCN`, 22.5, { bold: true, size: 11 });
  wide(annual ? "(Áp dụng đối với tổ chức, cá nhân trả thu nhập chịu thuế từ tiền lương, tiền công)" : "(Áp dụng đối với tổ chức, cá nhân trả các khoản thu nhập từ tiền lương, tiền công )", 15, { bold: true, italic: true });
  wide(`[01]  Kỳ tính thuế: ${period}`, 15, { bold: true });
  line();
  put("C", "[02] Lần đầu", { bold: true, alignment: { horizontal: "right" } });
  put("D", "X", { bold: true, ...center, border: box });
  sheet.mergeCells(`E${row}:F${row}`);
  put("E", "[03] Bổ sung lần thứ:", { bold: true, alignment: { horizontal: "right" } });
  put("G", 0, { alignment: { horizontal: "left" } });
  if (annual) {
    line();
    sheet.mergeCells(`B${row}:C${row}`);
    sheet.mergeCells(`D${row}:G${row}`);
    put("B", "Trường hợp quyết toán:", { bold: true });
    put("D", "QT định kỳ", { bold: true, ...center });
    line(26);
    sheet.mergeCells(`C${row}:G${row}`);
    put("B", "[04]", { bold: true, ...center });
    put("C", "Tổ chức có quyết toán thuế theo uỷ quyền của cá nhân được điều chuyển từ tổ chức cũ đến tổ chức mới do tổ chức cũ thực hiện sáp nhập, hợp nhất, chia, tách, chuyển đổi loại hình doanh nghiệp hoặc điều chuyển trong cùng hệ thống", { bold: true });
  }
  const codes = annual ? ["[05]", "[06]", "[13]", "[14]"] : ["[04]", "[05]", "[12]", "[13]"];
  field(codes[0], "Tên người nộp thuế:", company);
  field(codes[1], "Mã số thuế:", taxCode);
  field(codes[2], "Tên đại lý thuế (nếu có):", "");
  field(codes[3], "Mã số thuế đại lý:", "");
  if (!annual) {
    line(18);
    sheet.mergeCells(`C${row}:G${row}`);
    put("B", "[15]", { bold: true, ...center });
    put("C", "Phân bổ thuế do có đơn vị hạch toán phụ thuộc tại địa bàn cấp tỉnh khác nơi có trụ sở chính:", { bold: true });
  }
  table(lines);
  if (annual) {
    line();
    line();
    sheet.mergeCells(`B${row}:G${row}`);
    put("B", "II. NGHĨA VỤ QUYẾT TOÁN THAY CHO CÁ NHÂN", { bold: true });
    table(settlement);
  }
  line();
  line(18);
  sheet.mergeCells(`C${row}:G${row}`);
  put("C", "NHÂN VIÊN ĐẠI LÝ THUẾ", { bold: true });
  for (const [label, signature, value] of [["Họ và tên:", "Người ký:", ""], ["Chứng chỉ hành nghề số:", "Ngày ký:", signedOn]]) {
    line(18);
    sheet.mergeCells(`E${row}:F${row}`);
    put("C", label, { bold: true });
    put("D", "", { border: box, fill: fill("FFFFFFFF") });
    put("E", signature, { bold: true, alignment: { horizontal: "right" } });
    put("G", value, { bold: true, ...center, border: box, fill: fill("FFFFFFFF") });
  }
  line();
  return Buffer.from(await book.xlsx.writeBuffer());
}
