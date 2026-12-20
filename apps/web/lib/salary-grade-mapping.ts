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

export function gradeMappingError(rows: GradeMapping[]) {
  const entries = new Map<string, string>();
  const columns = new Set<string>();
  for (const {field, column} of rows) {
    const label = gradeFields.find(([id]) => field === id)?.[1];
    if (!label || !column) return "Vui lòng chọn đủ trường và cột.";
    if (entries.has(field)) return "Trường “" + label + "” đã được chọn hai lần.";
    if (columns.has(column)) return "Cột " + column + " đã được chọn hai lần.";
    entries.set(field, column);
    columns.add(column);
  }
  const missing = gradeFields.find(([id]) => mandatoryGradeFields.has(id) && !entries.has(id));
  return missing ? "Thiếu trường “" + missing[1] + "”." : "";
}
