export const gradeFields = [
  ["code", "Mã ngạch"], ["name", "Tên ngạch"], ["description", "Mô tả"],
  ["positions", "Áp dụng cho vị trí"], ["kind", "Loại bậc lương"],
  ["editable", "Cho phép sửa số tiền trên hợp đồng"], ["status", "Trạng thái"],
  ["level", "Bậc"], ["amount", "Mức lương (đ/tháng)"], ["min", "Lương Min"],
  ["max", "Lương Max"], ["months", "Thời gian giữ bậc"], ["baseAmount", "Đơn giá lương"], ["coefficient", "Hệ số"]
] as const;
export const mandatoryGradeFields = new Set(["code", "name", "positions"]);
export type GradeMapping = { key: number; field: string; column: string };

export function initialGradeMapping(): GradeMapping[] {
  return gradeFields.map(([field], key) => ({ key, field, column: String.fromCharCode(65 + key) }));
}

export type ImportFields = readonly (readonly [string, string])[];

export function gradeMappingError(
  rows: GradeMapping[], fields: ImportFields = gradeFields, required: ReadonlySet<string> = mandatoryGradeFields
) {
  const entries = new Map<string, string>();
  const columns = new Set<string>();
  for (const {field, column} of rows) {
    const label = fields.find(([id]) => field === id)?.[1];
    if (!label || !column) return "Vui lòng chọn đủ trường và cột.";
    if (entries.has(field)) return "Trường “" + label + "” đã được chọn hai lần.";
    if (columns.has(column)) return "Cột " + column + " đã được chọn hai lần.";
    entries.set(field, column);
    columns.add(column);
  }
  const missing = fields.find(([id]) => required.has(id) && !entries.has(id));
  return missing ? "Thiếu trường “" + missing[1] + "”." : "";
}

// Trial's picker offers exactly 80 columns. The server still accepts legacy mappings.
export const gradeColumns = Array.from({ length: 80 }, (_, index) => {
  const prefix = index < 26 ? "" : String.fromCharCode(64 + Math.floor(index / 26));
  const value = prefix + String.fromCharCode(65 + index % 26);
  return { value, label: value };
});
