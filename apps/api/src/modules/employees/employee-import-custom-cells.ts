import { BadRequestException } from "@nestjs/common";
import type { CellValue } from "../../common/import-export/import-export.types";
import { dateCell } from "../../common/import-export/spreadsheet";
import { employeeFieldCatalog, employeeFieldMany, employeeFieldReference, type EmployeeFieldDefinition } from "../employee-fields/employee-field-values";

// HR-35: cells follow Trial's profile export (18/12/2026 export of tenant fields):
// user/users and other links by display name, options/radio by label, and a
// table field as a JSON array of rows keyed by child-field names, e.g.
// [{"Thời gian kiểm tra sức khỏe":"2026-09-14","Kết quả kiểm tra sức khỏe":"..."}].
// Codes, e-mails and stored option values are also accepted to break name ties.
export type ImportReferenceType = "user" | "employee" | "department" | "contract";
export type ImportReferenceEntry = { id: string; keys: string[] };
export type ImportReferences = Partial<Record<ImportReferenceType, ImportReferenceEntry[]>>;

const fail = (message: string): never => { throw new BadRequestException(message); };
const fold = (value: string) => value.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("vi");
const splitList = (value: string) => value.split(/[,;\n]/).map(part => part.trim()).filter(Boolean);

export function importReferenceType(field: EmployeeFieldDefinition): ImportReferenceType | null {
  if (!employeeFieldReference(field.type)) return null;
  if (field.type === "user" || field.type === "users") return "user";
  if (field.type === "department") return "department";
  return field.objectType === "file" ? null : field.objectType;
}

// Files cannot be named in a spreadsheet: they belong to the uploader and have no stable label.
export function employeeFieldImportable(field: EmployeeFieldDefinition): boolean {
  if (field.type === "objects" && field.objectType === "file") return false;
  return field.type !== "tableplus" || field.children.every(child => employeeFieldImportable(child));
}

export function referenceTypesOf(fields: EmployeeFieldDefinition[]): Set<ImportReferenceType> {
  const types = new Set<ImportReferenceType>();
  const visit = (field: EmployeeFieldDefinition) => { const type = importReferenceType(field); if (type) types.add(type); field.children.forEach(visit); };
  fields.forEach(visit);
  return types;
}

function scalarCell(field: EmployeeFieldDefinition, value: CellValue, references: ImportReferences): unknown {
  if (value === null || value === "") return null;
  if (typeof value === "boolean") return fail(`${field.name}: giá trị không hợp lệ.`);
  if (field.type === "date") { const parsed = dateCell(value); return parsed instanceof Date ? parsed.toISOString().slice(0, 10) : fail(`${field.name}: ngày không hợp lệ.`); }
  if (value instanceof Date) {
    if (field.type === "monthyear") return value.toISOString().slice(0, 7);
    if (field.type === "time") return value.toISOString().slice(11, 16);
    return value.toISOString();
  }
  const text = typeof value === "number" ? String(value) : value.trim();
  if (employeeFieldCatalog(field.type)) {
    const key = fold(text);
    const option = field.options.find(item => fold(item.label) === key) ?? field.options.find(item => fold(item.value) === key);
    return option ? option.value : fail(`${field.name}: không có lựa chọn "${text}".`);
  }
  const type = importReferenceType(field);
  if (type) {
    const key = fold(text);
    const matches = (references[type] ?? []).filter(entry => entry.keys.some(candidate => fold(candidate) === key));
    if (!matches.length) return fail(`${field.name}: không tìm thấy "${text}".`);
    if (new Set(matches.map(entry => entry.id)).size > 1) return fail(`${field.name}: có nhiều đối tượng tên "${text}", hãy ghi mã thay cho tên.`);
    return matches[0].id;
  }
  if (employeeFieldReference(field.type)) return fail(`${field.name}: trường tệp không hỗ trợ import.`);
  return typeof value === "number" ? value : text;
}

function tableCell(field: EmployeeFieldDefinition, value: CellValue, references: ImportReferences): unknown {
  if (typeof value !== "string") return fail(`${field.name}: nhập bảng dưới dạng danh sách JSON như file export.`);
  let rows: unknown;
  try { rows = JSON.parse(value); } catch { return fail(`${field.name}: nhập bảng dưới dạng danh sách JSON như file export.`); }
  if (!Array.isArray(rows)) return fail(`${field.name}: nhập bảng dưới dạng danh sách JSON như file export.`);
  return rows.map((raw, index) => {
    if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return fail(`${field.name}: dòng ${index + 1} không hợp lệ.`);
    const row: Record<string, unknown> = {};
    for (const [name, cell] of Object.entries(raw as Record<string, unknown>)) {
      const child = field.children.find(item => fold(item.name) === fold(name));
      if (!child?.id) return fail(`${field.name}: không có cột "${name}".`);
      if (cell !== null && !["string", "number", "boolean"].includes(typeof cell)) return fail(`${field.name} › ${child.name}: giá trị không hợp lệ.`);
      const converted = importCustomCell(child, cell as CellValue, references);
      if (converted !== null) row[child.id] = converted;
    }
    return row;
  });
}

// Converts one spreadsheet cell into the shape normalizeEmployeeFieldValue stores.
export function importCustomCell(field: EmployeeFieldDefinition, value: CellValue, references: ImportReferences): unknown {
  if (!employeeFieldImportable(field)) return fail(`${field.name}: trường tệp không hỗ trợ import.`);
  if (value === null || typeof value === "string" && !value.trim()) return null;
  if (field.type === "tableplus") return tableCell(field, value, references);
  if (!employeeFieldMany(field)) return scalarCell(field, value, references);
  const parts = typeof value === "string" ? splitList(value) : [value];
  const scalar = { ...field, multiple: false, type: field.type === "users" ? "user" : field.type === "checkbox" ? "radio" : field.type } as EmployeeFieldDefinition;
  return [...new Set(parts.map(part => scalarCell(scalar, part, references)))];
}

// The inverse, for the import preview: the same display text Trial's export
// writes, so reviewers compare names and labels rather than stored IDs.
export function displayCustomValue(field: EmployeeFieldDefinition, value: unknown, references: ImportReferences): unknown {
  if (value === null || value === undefined) return null;
  if (field.type === "tableplus") {
    if (!Array.isArray(value)) return null;
    return JSON.stringify(value.map(row => Object.fromEntries(field.children.flatMap(child => {
      const shown = displayCustomValue(child, (row as Record<string, unknown>)[child.id!], references);
      return shown === null || shown === "" ? [] : [[child.name, shown]];
    }))));
  }
  const one = (item: unknown) => {
    if (employeeFieldCatalog(field.type)) return field.options.find(option => option.value === item)?.label ?? String(item);
    const type = importReferenceType(field);
    return type ? references[type]?.find(entry => entry.id === item)?.keys[0] ?? String(item) : item;
  };
  return Array.isArray(value) ? value.map(one).join(", ") : one(value);
}
