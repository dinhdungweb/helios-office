import * as ExcelJS from "exceljs";
import { dateCell, textCell } from "../../common/import-export/spreadsheet";
import type { MappingField, SheetRow } from "../../common/import-export/import-export.types";
import type { CreateContractDto } from "./contracts.dto";

const field = (key: string, label: string, required = false) => ({ key, label, required });
export const recordFields = [
  field("code", "Mã HĐ", true),
  field("employeeCode", "Nhân sự (Mã NS)", true),
  field("jobLevelId", "Cấp bậc"),
  field("workingHours", "Giờ làm việc"),
  field("salary", "Lương vị trí"),
  field("allowance", "Lương phụ cấp"),
  field("contractTypeId", "Tên hợp đồng", true),
  field("workMode", "Hình thức hợp đồng"),
  field("departmentId", "Phòng ban"),
  field("positionId", "Vị trí"),
  field("jobTitleId", "Chức vụ"),
  field("workplaceId", "Nơi làm việc"),
  field("startDate", "Hiệu lực từ ngày", true),
  field("endDate", "Đến ngày"),
  field("signerId", "Người ký (Mã NS)"),
  field("signedDate", "Ngày ký"),
  field("status", "Tình trạng"),
  field("parent", "Hợp đồng cha (Mã HĐ)"),
  field("digital", "Ký số"),
  field("note", "Mô tả"),
  field("authorizationNumber", "Giấy uỷ quyền số"),
  field("currencyCode", "Mã tiền tệ"),
  field("exchangeRate", "Tỷ giá")
];
export const salaryFields = [field("code", "Mã HĐ", true), field("effectiveFrom", "Từ ngày", true), field("note", "Ghi chú")];
export type Component = { id: string; code: string; name: string; kind: string };
export type Period = NonNullable<CreateContractDto["salaryProfiles"]>[number];
export type Values = Record<string, string>;
export type Issue = { column: string; message: string };
export const lower = (s: string) => s.trim().toLowerCase();
export const iso = (d: Date) => d.toISOString().slice(0, 10);

export function readCells({ values }: SheetRow) {
  const cells: Values = {};
  for (const [key, value] of Object.entries(values)) {
    const raw = textCell(value);
    if (!raw) continue;
    if (["effectiveFrom", "startDate", "endDate", "signedDate"].includes(key)) {
      const date = dateCell(value);
      cells[key] = date instanceof Date && Number.isFinite(date.getTime()) ? iso(date) : raw;
    } else cells[key] = raw;
  }
  return cells;
}

export function resolveValue<T extends { name?: string; code?: string | null }>(choices: T[], input: string) {
  const matches = choices.filter((item) => [item.name, item.code].some((val) => val && lower(val) === lower(input)));
  return matches.length === 1 ? matches[0] : undefined;
}

export function parsePeriod(cells: Values, components: Component[], salarySheet: boolean, issues: Issue[]): Period | undefined {
  const lines: Period["lines"] = [];
  const effectiveFrom = cells.effectiveFrom || cells.startDate;
  const add = (column: string, component: Component | undefined, raw: string) => {
    if (!component || lines.some((l) => l.componentId === component.id)) {
      issues.push({
        column,
        message: "Không xác định được khoản lương, phụ cấp hoặc khoản bị lặp. Ghi rõ tên khoản và số tiền."
      });
      return;
    }
    const value = raw.trim().replace(/\s*(đ|₫|vnd)$/i, "");
    if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)$/.test(value) || Number(value.replace(/[,.]/g, "")) > 999999999999) {
      issues.push({ column, message: "Nhập số tiền nguyên không âm, tối đa 12 chữ số." });
      return;
    }
    lines.push({ componentId: component.id, amount: Number(value.replace(/[,.]/g, "")) });
  };
  for (const [key, value] of Object.entries(cells)) {
    if (key.startsWith("component:"))
      add(
        key,
        components.find((c) => c.id === key.slice(10)),
        value
      );
    if (key === "salary" || key === "allowance") {
      const choices = components.filter((c) => c.kind === key);
      for (const part of value
        .split(/[;\n]/)
        .map((x) => x.trim())
        .filter(Boolean)) {
        if (/^Từ ngày /i.test(part)) {
          const day = dateCell(part.slice(8));
          if (!(day instanceof Date) || iso(day) !== effectiveFrom)
            issues.push({ column: key, message: "Dùng Import lương, phụ cấp cho kỳ khác ngày bắt đầu." });
          continue;
        }
        const pair = part.replace(/^-\s+/, "").split(/\s*:\s*/);
        add(
          key,
          pair.length === 2 ? resolveValue(choices, pair[0]) : choices.length === 1 ? choices[0] : undefined,
          pair.at(-1)!
        );
      }
    }
  }
  if (!lines.length) {
    if (salarySheet) issues.push({ column: "effectiveFrom", message: "Thiếu số tiền lương hoặc phụ cấp." });
    return;
  }
  return { effectiveFrom, lines, ...(salarySheet ? { note: cells.note } : {}) };
}

export async function recordTemplate(fields: MappingField[]) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Sheet1", {
    properties: { defaultRowHeight: 18 },
    pageSetup: { margins: { left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 } }
  });
  const required = fields.filter((f) => f.required);
  sheet.columns = required.map(({ key, label }, i) => ({
    header: key === "employeeCode" ? "Nhân sự" : label,
    width: [6, 8.4, 14.4, 19.2][i]
  }));
  sheet.autoFilter = "A1:D1";
  sheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, size: 11, name: "Arial", family: 2, scheme: "minor", color: { theme: 1 } };
    const thin = { style: "thin" as const };
    cell.border = { left: thin, right: thin, top: thin, bottom: thin };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });
  return { fileName: "mau-import-hop-dong-lao-dong.xlsx", body: Buffer.from(await book.xlsx.writeBuffer()) };
}
