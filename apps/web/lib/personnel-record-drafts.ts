import type { EmployeeRecords } from "./employee-records";
import type { RecordResource } from "./employee-records-actions";

// Records use distinct, permission-checked endpoints. They never enter general profileData.
export const recordGroups = {
  tax: "Mã số thuế và bảo hiểm",
  national_id: "Căn cước",
  passport: "Hộ chiếu",
  bank: "Tài khoản ngân hàng",
  work_permit: "Giấy phép lao động",
  visa: "Thị thực/Tạm trú",
  family: "Người thân",
  education: "Quá trình học tập",
  experience: "Kinh nghiệm làm việc",
  certificate: "Chứng chỉ"
};
export type RecordGroup = keyof typeof recordGroups;
type Values = Record<string, string>;
export type RecordRow = {
  id?: string;
  key: string;
  initial: Values;
  values: Values;
  masked: Values;
  files: Record<string, File>;
  cleared?: Record<string, boolean>;
  removed?: boolean;
};
export type PersonnelRecordDrafts = Record<RecordGroup, RecordRow[]>;
const groups = Object.keys(recordGroups) as RecordGroup[];
const numberPattern = /^[0-9A-Za-z][0-9A-Za-z ./-]{2,39}$/;
const noteKeys: Partial<Record<RecordGroup, Values>> = {
  certificate: { version: "Phiên bản", issueRound: "Lần phát hành" },
  education: { mode: "Hình thức đào tạo" },
  family: { identityIssuedDate: "Ngày cấp CCCD", identityIssuedPlace: "Nơi cấp CCCD" }
};

export function canWriteGroup(records: EmployeeRecords, group: RecordGroup) {
  return group === "education" || group === "certificate" || group === "experience"
    ? records.permissions.canManage : records.permissions.canManageSensitive;
}

export function newRecordRow(key: string, item?: Record<string, unknown>, group?: RecordGroup): RecordRow {
  const values: Values = {};
  const masked: Values = {};
  for (const [field, value] of Object.entries(item ?? {})) {
    if (value && typeof value === "object" && "value" in value && "masked" in value) {
      if (typeof value.value === "string") values[field] = value.value;
      else if (typeof value.masked === "string") masked[field] = value.masked;
    } else if (typeof value === "string") values[field] = value;
    else if (typeof value === "boolean") values[field] = value ? "yes" : "no";
  }
  // The create form serializes these labels into note. Preserve every unrelated note fragment.
  const parts = (values.note ?? "").split("; ");
  for (const [field, label] of Object.entries(group && noteKeys[group] || {})) {
    const index = parts.findIndex(part => part.startsWith(label + ": "));
    if (index >= 0) values[field] = parts.splice(index, 1)[0].slice(label.length + 2);
  }
  values.note = parts.join("; ");
  return { id: values.id, key, initial: values, values, masked, files: {} };
}

export function makePersonnelRecordDrafts(records: EmployeeRecords | null) {
  const drafts = {} as PersonnelRecordDrafts;
  for (const group of groups) {
    if (!records?.permissions.canView) { drafts[group] = []; continue; }
    let rows: Array<Record<string, unknown>>;
    switch (group) {
      case "tax": rows = [{ taxCode: records.identity.taxCode, socialInsuranceNumber: records.identity.socialInsuranceNumber }]; break;
      case "bank": rows = records.bankAccounts; break;
      case "family": rows = records.relatives; break;
      case "education": case "certificate": rows = records.qualifications.filter(row => row.kind === group); break;
      case "experience": rows = records.experiences; break;
      default: rows = records.identity.documents.filter(row => row.kind === group);
    }
    drafts[group] = rows.map(row => newRecordRow(String(row.id ?? group), row, group));
    if (!rows.length && canWriteGroup(records, group)) drafts[group].push(newRecordRow(group));
  }
  return drafts;
}

type Change = { resource: RecordResource; method: "POST" | "PATCH" | "PUT" | "DELETE"; itemId?: string; body?: Record<string, unknown> };
const slotKeys = {
  identityFrontImage: "frontFileId", identityBackImage: "backFileId", passportImage: "frontFileId",
  certificateAttachment: "attachmentFileId"
} as const;

export function recordSlot(field: string) {
  if (!Object.hasOwn(slotKeys, field)) throw new Error("Vị trí đính kèm không hợp lệ.");
  return slotKeys[field as keyof typeof slotKeys];
}

type Upload = { body: Record<string, unknown>; slot: ReturnType<typeof recordSlot>; file: File };

function delta(row: RecordRow, group: RecordGroup) {
  const fields: Record<string, unknown> = {};
  const note = noteKeys[group] ?? {};
  let updateNote = false;
  for (const [key, raw] of Object.entries(row.values)) {
    const value = raw.trim();
    if (value === (row.initial[key] ?? (key === "isDependent" ? "no" : "")).trim()) continue;
    if (key === "note" || Object.hasOwn(note, key)) { updateNote = true; continue; }
    if (key === "isDependent") fields[key] = value === "yes";
    else if (/Date$|^dependent(From|To)$/.test(key) || key === "certificateTypeId" || ["frontFileId", "backFileId", "attachmentFileId"].includes(key)) fields[key] = value || null;
    else if (["identityNumber", "taxCode", "socialInsuranceNumber"].includes(key) || (key === "number" && group !== "certificate")) {
      if (value && !numberPattern.test(value)) throw new Error(recordGroups[group] + " có số không hợp lệ. Nhập từ 3 đến 40 ký tự.");
      if (!value && key !== "number" && !row.cleared?.[key]) throw new Error("Để xóa số đã lưu, bấm nút × tại ô cần xóa và xác nhận.");
      fields[key] = value || null;
    } else fields[key] = value;
  }
  if (updateNote) {
    const parts = Object.entries(note).filter(([key]) => row.values[key]?.trim()).map(([key, label]) => label + ": " + row.values[key].trim());
    const combined = [...parts, row.values.note?.trim()].filter(Boolean).join("; ");
    fields.note = combined;
    if (combined.length > 1000) throw new Error("Ghi chú tối đa 1.000 ký tự.");
  }
  return fields;
}

function rowResource(group: RecordGroup): RecordResource {
  switch (group) {
    case "family": return "dependents";
    case "education": case "certificate": return "qualifications";
    case "experience": return "experiences";
    default: return "identity-documents";
  }
}

// The API compares the entire original snapshot inside its replace transaction.
// Include deleted accounts, exclude unsaved drafts, and never refresh just before PUT.
export function bankVersions(snapshot: ReadonlyArray<{ id: string; updatedAt?: string }>) {
  const versions = [];
  for (const { id, updatedAt } of snapshot) {
    if (!updatedAt) return null;
    versions.push({ id, updatedAt });
  }
  return versions;
}

function bankChange(rows: RecordRow[]): Change | null {
  const accounts = [];
  let changed = false;
  for (const row of rows) {
    if (row.removed) { if (row.id) changed = true; continue; }
    const fields = delta(row, "bank");
    if (!row.id && !Object.keys(fields).length) continue;
    if (Object.keys(fields).length) changed = true;
    const { bankName, bankBranch, accountName, isPrimary } = row.values;
    const number = row.values.accountNumber?.trim();
    if (!row.id || fields.accountNumber !== undefined) {
      if (!number || !/^[0-9][0-9 .-]{4,39}$/.test(number)) throw new Error("Số tài khoản không hợp lệ.");
    }
    accounts.push({
      id: row.id, bankName: bankName?.trim(), bankBranch: bankBranch?.trim(), accountName: accountName?.trim(),
      isPrimary: isPrimary === "yes", ...(fields.accountNumber !== undefined ? { accountNumber: number } : {})
    });
  }
  if (!changed) return null;
  if (accounts.length > 5) throw new Error("Mỗi hồ sơ có tối đa 5 tài khoản ngân hàng.");
  if (accounts.some(a => !(a.bankName?.length >= 2 && a.accountName?.length >= 2))) throw new Error("Nhập tên tài khoản và chọn ngân hàng.");
  const expectedVersions = bankVersions(rows.flatMap(row => row.id ? [{ id: row.id, updatedAt: row.initial.updatedAt }] : []));
  if (!expectedVersions) throw new Error("Thiếu phiên bản tài khoản ngân hàng. Vui lòng tải lại hồ sơ.");
  return { resource: "bank-accounts", method: "PUT", body: { accounts, expectedVersions } };
}

// Build the entire plan before submitting. Only explicit removals can trigger DELETE.
// Masked numbers are placeholders and never used to construct a request.
export function personnelRecordPlan(records: EmployeeRecords | null, drafts: PersonnelRecordDrafts) {
  const writes: Change[] = [];
  const deletes: Change[] = [];
  const uploads: Upload[] = [];
  if (!records?.permissions.canView) return { writes, deletes, uploads };
  for (const group of groups) {
    if (!canWriteGroup(records, group)) continue;
    if (group === "bank") {
      const change = bankChange(drafts.bank);
      if (change) writes.push(change);
      continue;
    }
    const resource = rowResource(group);
    for (const row of drafts[group]) {
      if (row.removed) {
        if (row.id) deletes.push({ resource, itemId: row.id, method: "DELETE" });
        continue;
      }
      const body = delta(row, group);
      const files = Object.entries(row.files);
      for (const [fieldName, file] of files) {
        if (!file.size || file.size > 5 * 1024 * 1024) throw new Error(recordGroups[group] + " cần tệp có dữ liệu, tối đa 5 MB mỗi tệp.");
        if (fieldName === "certificateAttachment" && !/\.(pdf|docx?|xlsx?|jpe?g|png|webp)$/i.test(file.name)) {
          throw new Error("Tệp chứng chỉ cần ở định dạng PDF, Word, Excel, JPG, PNG hoặc WebP.");
        }
        if (fieldName !== "certificateAttachment" && !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          throw new Error("Ảnh giấy tờ phải là JPG, PNG hoặc WebP.");
        }
        // Bind to this exact write, including POST rows that do not yet have an id.
        uploads.push({ body, slot: recordSlot(fieldName), file });
      }
      if (!Object.keys(body).length && !files.length) continue;
      if (group === "tax") {
        writes.push({ resource: "tax-insurance", method: "PUT", body });
        continue;
      }
      const v = row.values;
      for (const [start, end] of [[v.fromDate, v.toDate], [v.fromDate, v.expiryDate], [v.issuedDate, v.expiryDate], [v.dependentFrom, v.dependentTo]]) {
        if (start && end && start > end) throw new Error(recordGroups[group] + " có ngày kết thúc trước ngày bắt đầu.");
      }
      switch (resource) {
        case "identity-documents":
          if (!v.number?.trim() && !row.masked.number) throw new Error("Nhập số giấy tờ cho " + recordGroups[group].toLocaleLowerCase("vi") + ".");
          if (!row.id) body.kind = group;
          break;
        case "dependents":
          if (!(v.fullName?.trim().length >= 2)) throw new Error("Nhập họ và tên người thân.");
          if (!row.id && !v.relation) body.relation = "other";
          if (v.isDependent === "yes" && !v.dependentFrom) throw new Error("Người phụ thuộc cần có ngày bắt đầu giảm trừ.");
          if (body.isDependent && v.dependentFrom) body.dependentFrom = v.dependentFrom;
          break;
        case "experiences":
          if (!(v.company?.trim().length >= 2)) throw new Error("Nhập tên công ty ở mục Kinh nghiệm làm việc.");
          break;
        case "qualifications":
          if (!row.id) {
            body.kind = group;
            const name = group === "education" ? v.level || v.major || v.institution : v.number || "Chứng chỉ";
            if (group === "education" && !(name?.trim().length >= 2)) throw new Error("Nhập chuyên ngành, trình độ hoặc nơi đào tạo.");
            body.name = name.trim().length >= 2 ? name.trim() : "Chứng chỉ";
          }
          break;
      }
      writes.push({ resource, method: row.id ? "PATCH" : "POST", itemId: row.id, body });
    }
  }
  return { writes, deletes, uploads };
}

export function validatePersonnelRecords(records: EmployeeRecords | null, drafts: PersonnelRecordDrafts): string | null {
  try {
    personnelRecordPlan(records, drafts);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Vui lòng kiểm tra lại các thông tin hồ sơ.";
  }
}
