import type { PersonnelAddressConversion } from "./personnel-address-conversion";
import type { OcrCard } from "./personnel-ocr";

export const reviewLabels = {
  fullName: "Họ và tên", number: "Số CC/CCCD/CMT", birthDate: "Ngày sinh", gender: "Giới tính",
  nationality: "Quốc tịch", hometown: "Nguyên quán", permanentAddress: "Thường trú", issuedDate: "Ngày cấp",
  issuedPlace: "Nơi cấp", permanentWard: "Địa chỉ"
};
export type ReviewField = keyof typeof reviewLabels;
export type ReviewRow = {field: ReviewField; value: string};
export type IdentityReview = {rows: ReviewRow[]; choices: string[]; note?: string};
export const reviewFields = Object.keys(reviewLabels) as ReviewField[];

// Only an unambiguous match may prefill the ward. A split requires the user
// to pick the right destination or remove that row before applying the draft.
export function reviewIdentity(card: OcrCard, conversion?: PersonnelAddressConversion): IdentityReview {
  const values: Partial<Record<ReviewField, string>> = {...card};
  let note: string | undefined;
  let choices: string[] = [];
  if (conversion) {
    if (conversion.status === "unresolved") {
      note = "Chưa xác định được đơn vị hành chính mới. Hãy kiểm tra địa chỉ thường trú trước khi cập nhật.";
    } else {
      values.permanentAddress = conversion.street;
      if (conversion.status === "ambiguous") {
        choices = conversion.options.map(option => option.ward);
        values.permanentWard = "";
        note = "Địa chỉ cũ có nhiều kết quả. Hãy chọn đúng phường, xã hoặc bỏ dòng Địa chỉ.";
      } else {
        values.permanentWard = conversion.options[0].ward;
      }
    }
  }
  const rows = reviewFields.flatMap(field => {
    const value = values[field];
    return value === undefined ? [] : [{field, value}];
  });
  return {rows, choices, note};
}

export function reviewedIdentityValues(rows: ReviewRow[]) {
  const values: Partial<Record<ReviewField, string>> = {};
  for (const {field, value} of rows) {
    if (!value.trim() && field !== "permanentAddress") return {error: "Nhập " + reviewLabels[field] + " hoặc bỏ dòng này."};
    if (field === "number" && !/^(?:\d{9}|\d{12})$/.test(value.trim())) return {error: "Số CC/CCCD/CMT phải gồm 9 hoặc 12 chữ số."};
    values[field] = value.trim();
  }
  if (values.birthDate && values.issuedDate && values.birthDate > values.issuedDate) return {error: "Ngày cấp không được trước ngày sinh."};
  return {values};
}
