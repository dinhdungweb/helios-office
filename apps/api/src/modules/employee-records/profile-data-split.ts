// Phase 4 task 6 (docs/design/employee-profile-contract.md §9): the old create form put every
// personal field into Employee.profileData as plain text. splitProfileData() takes those keys out and
// returns them as typed records, ready to be encrypted into their own tables; what is left
// (health, party membership, addresses…) stays in profileData. Pure, so the API and the migration
// script share it and it is easy to test.
//
// Old data was typed by hand: a key may hold a string or an array (a repeated form row), arrays of a
// group may differ in length, dates may be "YYYY-MM-DD", "DD/MM/YYYY" or "MM/YYYY". Whatever cannot
// be read is reported in `problems`, never dropped silently.

import { normalizePiiNumber } from "../../common/pii/pii-cipher.service";

type Raw = Record<string, unknown>;

export type SplitIdentityDocument = {
  kind: "national_id" | "passport" | "visa" | "work_permit";
  number: string;
  issuedDate: string | null;
  issuedPlace: string | null;
  expiryDate: string | null;
  subType: string | null;
};
export type SplitBankAccount = { bankName: string; bankBranch: string | null; accountName: string | null; accountNumber: string; isPrimary: boolean };
export type SplitRelative = {
  fullName: string;
  relation: "father" | "mother" | "spouse" | "child" | "sibling" | "other";
  birthDate: string | null;
  phone: string | null;
  occupation?: string | null;
  permanentAddress?: string | null;
  temporaryAddress?: string | null;
  currentAddress?: string | null;
  identityNumber: string | null;
  taxCode: string | null;
  isDependent: boolean;
  dependentFrom: string | null;
  dependentTo: string | null;
  note: string | null;
};
export type SplitQualification = {
  certificateTypeId?:string|null;
  kind: "education" | "certificate";
  name: string;
  institution: string | null;
  major: string | null;
  level: string | null;
  number: string | null;
  fromDate: string | null;
  toDate: string | null;
  expiryDate: string | null;
  note: string | null;
};
export type SplitExperience = {
  company: string;
  position: string | null;
  fromDate: string | null;
  toDate: string | null;
  description: string | null;
  reference: string | null;
  referencePhone: string | null;
};
// The old form's salary block, moved to a salary profile (task 4). `raw` is what was typed, or
// `encrypted` when an earlier run (task 6) encrypted it in place; `amount` is the whole VND read from
// the plain text (null when unreadable or still encrypted).
export type SplitCompensation = {
  raw: string | null;
  encrypted: string | null;
  amount: number | null;
  type: string | null;
  form: string | null;
  startDate: string | null;
  note: string | null;
};

export type ProfileDataSplit = {
  identityDocuments: SplitIdentityDocument[];
  taxCode: string | null;
  socialInsuranceNumber: string | null;
  bankAccounts: SplitBankAccount[];
  relatives: SplitRelative[];
  qualifications: SplitQualification[];
  experiences: SplitExperience[];
  compensation: SplitCompensation | null;
  // profileData without the keys above.
  rest: Raw;
  problems: string[];
};

const GROUPS = {
  identity: ["identityNumber", "identityIssuedDate", "identityIssuedPlace"],
  passport: ["passportNumber", "passportType", "passportIssuedDate", "passportExpiredDate", "passportIssuedPlace"],
  workPermit: ["workPermitNumber", "workPermitIssuedDate", "workPermitExpiredDate"],
  visa: ["visaNumber", "visaIssuedDate", "visaExpiredDate"],
  bank: ["bankAccountNumber", "bankAccountName", "bankName", "bankBranch"],
  family: ["familyRelation", "familyName", "familyBirthDate", "familyPhone", "familyIdentity", "familyIdentityDate", "familyIdentityPlace", "familyDependent", "familyFromDate", "familyToDate", "familyTaxCode"],
  study: ["studyFrom", "studyTo", "studyType", "studyMajor", "studyLevel", "studyPlace"],
  certificate: ["certificateNumber", "certificateIssuer", "certificateType", "certificateTypeId", "certificateVersion", "certificateIssueRound", "certificateStart", "certificateEnd"],
  experience: ["experienceFrom", "experienceTo", "experienceCompany", "experiencePosition", "experienceReference", "experiencePhone", "experienceDescription"]
} as const;

const SINGLE_KEYS = ["taxCode", "socialInsuranceNumber"] as const;
export const COMPENSATION_AMOUNT_KEY = "compensationAmount";
const COMPENSATION_KEYS = [COMPENSATION_AMOUNT_KEY, "compensationType", "compensationForm", "compensationStartDate", "compensationNote"];
// An amount that could not be read stays here, encrypted, for HR to look at; never moved again.
export const COMPENSATION_UNREADABLE_KEY = "compensationUnreadable";

// Every key the split takes out of profileData.
export const MOVED_PROFILE_KEYS: readonly string[] = [...SINGLE_KEYS, ...Object.values(GROUPS).flat(), ...COMPENSATION_KEYS];

// Keys that must never stay in profileData as plain text (the migration's final check).
export const SENSITIVE_PROFILE_KEYS: readonly string[] = [
  "identityNumber", "passportNumber", "workPermitNumber", "visaNumber", "taxCode", "socialInsuranceNumber",
  "bankAccountNumber", "familyIdentity", "familyTaxCode", "compensationAmount"
];

export const PROFILE_DATA_MIGRATED_KEY = "_migratedAt";

// Whether profileData still holds anything the split would move. The salary block counts only with
// an amount (the old form always sent its default type "salary").
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function hasMovableProfileData(data: unknown, _isEncrypted?: (value: unknown) => boolean) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  return MOVED_PROFILE_KEYS.some((key) => {
    const value = (data as Raw)[key];
    if (value === undefined || value === null || value === "") return false;
    if (COMPENSATION_KEYS.includes(key)) return key === COMPENSATION_AMOUNT_KEY;
    return true;
  });
}

function list(value: unknown): string[] {
  const items = Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
  return items.map((item) => (typeof item === "string" ? item.trim() : typeof item === "number" ? String(item) : ""));
}

function text(value: string | undefined) {
  return value && value !== "none" ? value : null;
}

// Rows of a repeatable group: the n-th value of each key belongs to row n.
function rows(data: Raw, keys: readonly string[], label: string, problems: string[]) {
  const columns = keys.map((key) => list(data[key]));
  const lengths = new Set(columns.map((column) => column.length).filter((length) => length > 0));
  if (lengths.size > 1) problems.push(`${label}: các cột có số dòng khác nhau (${[...lengths].join(", ")}), đã ghép theo thứ tự.`);
  const count = Math.max(0, ...columns.map((column) => column.length));
  return Array.from({ length: count }, (_, row) => Object.fromEntries(keys.map((key, index) => [key, text(columns[index][row])])) as Record<string, string | null>);
}

function pad(value: number) {
  return String(value).padStart(2, "0");
}

// "YYYY-MM-DD", "YYYY-MM", "DD/MM/YYYY", "MM/YYYY" → "YYYY-MM-DD" (first day when only a month).
export function readDate(value: string | null, label: string, problems: string[]): string | null {
  if (!value) return null;
  let year: number, month: number, day: number;
  let match: RegExpMatchArray | null;
  if ((match = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  else if ((match = value.match(/^(\d{4})-(\d{1,2})$/))) [year, month, day] = [Number(match[1]), Number(match[2]), 1];
  else if ((match = value.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/))) [year, month, day] = [Number(match[3]), Number(match[2]), Number(match[1])];
  else if ((match = value.match(/^(\d{1,2})[/.-](\d{4})$/))) [year, month, day] = [Number(match[2]), Number(match[1]), 1];
  else {
    problems.push(`${label}: không đọc được ngày "${value}".`);
    return null;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    problems.push(`${label}: ngày không hợp lệ "${value}".`);
    return null;
  }
  return `${year}-${pad(month)}-${pad(day)}`;
}

// A personal number: separators removed. The value itself never goes into a problem message.
function readNumber(value: string | null, label: string, problems: string[]) {
  if (!value) return null;
  const normalized = normalizePiiNumber(value);
  if (!/^[0-9A-Z]{3,40}$/.test(normalized)) {
    problems.push(`${label}: số không đúng định dạng (${normalized.length} ký tự), vẫn lưu mã hoá để HR kiểm tra.`);
    return normalized || null;
  }
  return normalized;
}

export function readAmount(value: string | null, problems: string[]) {
  if (!value) return null;
  const digits = value.replace(/[\s.,_]/g, "").replace(/(đ|vnd|vnđ)$/i, "");
  if (!/^\d{1,15}$/.test(digits)) {
    problems.push("Lương / phụ cấp: số tiền không đọc được, vẫn lưu mã hoá để HR kiểm tra.");
    return null;
  }
  return Number(digits);
}

const RELATION_WORDS: [RegExp, SplitRelative["relation"]][] = [
  [/^(father|bố|cha|ba)$/i, "father"],
  [/^(mother|mẹ|má)$/i, "mother"],
  [/^(spouse|vợ|chồng|vợ\s*\/\s*chồng)$/i, "spouse"],
  [/^(child|con|con trai|con gái)$/i, "child"],
  [/^(sibling|anh|chị|em|anh chị em)$/i, "sibling"]
];

function readRelation(value: string | null): SplitRelative["relation"] {
  if (!value) return "other";
  return RELATION_WORDS.find(([pattern]) => pattern.test(value.trim()))?.[1] ?? "other";
}

function joinNote(parts: [string, string | null][]) {
  const note = parts.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join("; ");
  return note || null;
}

export function splitProfileData(input: unknown): ProfileDataSplit {
  const data: Raw = input && typeof input === "object" && !Array.isArray(input) ? (input as Raw) : {};
  const problems: string[] = [];
  const rest: Raw = {};
  for (const [key, value] of Object.entries(data)) if (!MOVED_PROFILE_KEYS.includes(key)) rest[key] = value;

  const identityDocuments: SplitIdentityDocument[] = [];
  const documentGroups = [
    { kind: "national_id", keys: GROUPS.identity, label: "CCCD" },
    { kind: "passport", keys: GROUPS.passport, label: "Hộ chiếu" },
    { kind: "work_permit", keys: GROUPS.workPermit, label: "Giấy phép lao động" },
    { kind: "visa", keys: GROUPS.visa, label: "Thị thực" }
  ] as const;
  for (const group of documentGroups) {
    const [numberKey, ...others] = group.keys;
    for (const row of rows(data, group.keys, group.label, problems)) {
      const number = readNumber(row[numberKey], group.label, problems);
      if (!number) {
        if (others.some((key) => row[key])) problems.push(`${group.label}: có thông tin nhưng thiếu số giấy tờ, đã bỏ qua dòng.`);
        continue;
      }
      const get = (suffix: string) => row[group.keys.find((key) => key.endsWith(suffix)) ?? ""] ?? null;
      identityDocuments.push({
        kind: group.kind,
        number,
        issuedDate: readDate(get("IssuedDate"), `${group.label} — ngày cấp`, problems),
        issuedPlace: get("IssuedPlace"),
        expiryDate: readDate(get("ExpiredDate"), `${group.label} — ngày hết hạn`, problems),
        subType: get("Type")
      });
    }
  }

  const single = (key: (typeof SINGLE_KEYS)[number], label: string) => {
    const values = list(data[key]).filter(Boolean);
    if (values.length > 1) problems.push(`${label}: có ${values.length} giá trị, chỉ giữ giá trị đầu.`);
    return readNumber(values[0] ?? null, label, problems);
  };
  const taxCode = single("taxCode", "Mã số thuế");
  const socialInsuranceNumber = single("socialInsuranceNumber", "Số sổ BHXH");

  const bankAccounts: SplitBankAccount[] = [];
  for (const row of rows(data, GROUPS.bank, "Ngân hàng", problems)) {
    const accountNumber = readNumber(row.bankAccountNumber, "Số tài khoản", problems);
    if (!accountNumber) {
      if (row.bankName || row.bankAccountName || row.bankBranch) problems.push("Ngân hàng: có thông tin nhưng thiếu số tài khoản, đã bỏ qua dòng.");
      continue;
    }
    if (!row.bankName) problems.push("Ngân hàng: thiếu tên ngân hàng, đã ghi \"Chưa rõ\".");
    bankAccounts.push({ bankName: row.bankName ?? "Chưa rõ", bankBranch: row.bankBranch, accountName: row.bankAccountName, accountNumber, isPrimary: bankAccounts.length === 0 });
  }

  const relatives: SplitRelative[] = [];
  for (const row of rows(data, GROUPS.family, "Người thân", problems)) {
    if (!row.familyName) {
      // familyDependent defaults to "no" on the form, so an untouched row still sends it.
      if (row.familyIdentity || row.familyTaxCode || row.familyPhone || row.familyBirthDate) problems.push("Người thân: có thông tin nhưng thiếu họ tên, đã bỏ qua dòng.");
      continue;
    }
    relatives.push({
      fullName: row.familyName,
      relation: readRelation(row.familyRelation),
      birthDate: readDate(row.familyBirthDate, "Người thân — ngày sinh", problems),
      phone: row.familyPhone,
      identityNumber: readNumber(row.familyIdentity, "Người thân — số CCCD", problems),
      taxCode: readNumber(row.familyTaxCode, "Người thân — mã số thuế", problems),
      isDependent: /^(yes|true|on|có|1)$/i.test(row.familyDependent ?? ""),
      dependentFrom: readDate(row.familyFromDate, "Người thân — phụ thuộc từ ngày", problems),
      dependentTo: readDate(row.familyToDate, "Người thân — phụ thuộc đến ngày", problems),
      // The relatives table has no issue date / place for the identity card.
      note: joinNote([["Ngày cấp CCCD", row.familyIdentityDate], ["Nơi cấp CCCD", row.familyIdentityPlace]])
    });
  }

  const qualifications: SplitQualification[] = [];
  for (const row of rows(data, GROUPS.study, "Quá trình học tập", problems)) {
    if (!row.studyLevel && !row.studyMajor && !row.studyPlace) continue;
    qualifications.push({
      kind: "education",
      name: row.studyLevel ?? row.studyMajor ?? row.studyPlace ?? "Quá trình học tập",
      institution: row.studyPlace,
      major: row.studyMajor,
      level: row.studyLevel,
      number: null,
      fromDate: readDate(row.studyFrom, "Học tập — từ ngày", problems),
      toDate: readDate(row.studyTo, "Học tập — đến ngày", problems),
      expiryDate: null,
      note: joinNote([["Hình thức đào tạo", row.studyType]])
    });
  }
  for (const row of rows(data, GROUPS.certificate, "Chứng chỉ", problems)) {
    if (!row.certificateType && !row.certificateTypeId && !row.certificateNumber && !row.certificateIssuer) continue;
    qualifications.push({
      kind: "certificate",
      name: row.certificateType ?? row.certificateNumber ?? "Chứng chỉ",
      ...(row.certificateTypeId?{certificateTypeId:row.certificateTypeId}:{}),
      institution: row.certificateIssuer,
      major: null,
      level: null,
      number: row.certificateNumber,
      fromDate: readDate(row.certificateStart, "Chứng chỉ — ngày hiệu lực", problems),
      toDate: null,
      expiryDate: readDate(row.certificateEnd, "Chứng chỉ — ngày hết hiệu lực", problems),
      note: joinNote([["Phiên bản", row.certificateVersion], ["Lần phát hành", row.certificateIssueRound]])
    });
  }

  const experiences: SplitExperience[] = [];
  for (const row of rows(data, GROUPS.experience, "Kinh nghiệm", problems)) {
    if (!row.experienceCompany) {
      if (row.experiencePosition || row.experienceDescription) problems.push("Kinh nghiệm: thiếu tên công ty, đã bỏ qua dòng.");
      continue;
    }
    experiences.push({
      company: row.experienceCompany,
      position: row.experiencePosition,
      fromDate: readDate(row.experienceFrom, "Kinh nghiệm — từ tháng", problems),
      toDate: readDate(row.experienceTo, "Kinh nghiệm — đến tháng", problems),
      description: row.experienceDescription,
      reference: row.experienceReference,
      referencePhone: row.experiencePhone
    });
  }

  const amounts = list(data[COMPENSATION_AMOUNT_KEY]).filter(Boolean);
  const first = (key: string) => text(list(data[key]).find(Boolean));
  let compensation: SplitCompensation | null = null;
  if (amounts.length) {
    if (amounts.length > 1) problems.push(`Lương / phụ cấp: có ${amounts.length} số tiền, chỉ giữ số đầu.`);
    const encrypted = amounts[0].startsWith("pii:");
    compensation = {
      raw: encrypted ? null : amounts[0],
      encrypted: encrypted ? amounts[0] : null,
      amount: encrypted ? null : readAmount(amounts[0], problems),
      type: first("compensationType"),
      form: first("compensationForm"),
      startDate: readDate(first("compensationStartDate"), "Lương — từ ngày", problems),
      note: first("compensationNote")
    };
  }

  return { identityDocuments, taxCode, socialInsuranceNumber, bankAccounts, relatives, qualifications, experiences, compensation, rest, problems };
}

// The structured records sent by the create form, in the same shape (numbers normalized, rows with
// nothing in them dropped), so one import path stores both.
export type RecordsInput = {
  identityDocuments?: { kind: SplitIdentityDocument["kind"]; number: string; issuedDate?: string; issuedPlace?: string; expiryDate?: string; subType?: string }[];
  taxCode?: string;
  socialInsuranceNumber?: string;
  bankAccounts?: { bankName: string; bankBranch?: string; accountName: string; accountNumber?: string; isPrimary?: boolean }[];
  relatives?: {
    fullName: string; relation: SplitRelative["relation"]; birthDate?: string; phone?: string; occupation?: string;
    permanentAddress?: string | null; temporaryAddress?: string | null; currentAddress?: string | null;
    identityNumber?: string | null; taxCode?: string | null; isDependent?: boolean; dependentFrom?: string; dependentTo?: string; note?: string;
  }[];
  qualifications?: { certificateTypeId?:string|null;kind: SplitQualification["kind"]; name: string; institution?: string; major?: string; level?: string; number?: string; fromDate?: string; toDate?: string; expiryDate?: string; note?: string }[];
  experiences?: { company: string; position?: string; fromDate?: string; toDate?: string; description?: string; reference?: string; referencePhone?: string }[];
};

export function splitFromRecords(input: RecordsInput | undefined, base: ProfileDataSplit = splitProfileData({})): ProfileDataSplit {
  if (!input) return base;
  const n = (value: string | null | undefined) => (value ? normalizePiiNumber(value) : null);
  const t = (value: string | null | undefined) => value?.trim() || null;
  const hasPrimary = (input.bankAccounts ?? []).some((account) => account.isPrimary);
  return {
    ...base,
    identityDocuments: [
      ...base.identityDocuments,
      ...(input.identityDocuments ?? []).map((document) => ({ kind: document.kind, number: normalizePiiNumber(document.number), issuedDate: t(document.issuedDate), issuedPlace: t(document.issuedPlace), expiryDate: t(document.expiryDate), subType: t(document.subType) }))
    ],
    taxCode: n(input.taxCode) ?? base.taxCode,
    socialInsuranceNumber: n(input.socialInsuranceNumber) ?? base.socialInsuranceNumber,
    bankAccounts: [
      ...base.bankAccounts,
      ...(input.bankAccounts ?? []).filter((account) => account.accountNumber).map((account, index) => ({ bankName: account.bankName, bankBranch: t(account.bankBranch), accountName: t(account.accountName), accountNumber: normalizePiiNumber(account.accountNumber!), isPrimary: hasPrimary ? Boolean(account.isPrimary) : index === 0 && base.bankAccounts.length === 0 }))
    ],
    relatives: [
      ...base.relatives,
      ...(input.relatives ?? []).map((relative) => ({
        fullName: relative.fullName.trim(),
        relation: relative.relation,
        birthDate: t(relative.birthDate),
        phone: t(relative.phone),
        occupation: t(relative.occupation),
        permanentAddress: t(relative.permanentAddress),
        temporaryAddress: t(relative.temporaryAddress),
        currentAddress: t(relative.currentAddress),
        identityNumber: n(relative.identityNumber),
        taxCode: n(relative.taxCode),
        isDependent: Boolean(relative.isDependent),
        dependentFrom: t(relative.dependentFrom),
        dependentTo: t(relative.dependentTo),
        note: t(relative.note)
      }))
    ],
    qualifications: [
      ...base.qualifications,
      ...(input.qualifications ?? []).map((item) => ({ ...(item.certificateTypeId!==undefined?{certificateTypeId:item.certificateTypeId}:{}),kind: item.kind, name: item.name.trim(), institution: t(item.institution), major: t(item.major), level: t(item.level), number: t(item.number), fromDate: t(item.fromDate), toDate: t(item.toDate), expiryDate: t(item.expiryDate), note: t(item.note) }))
    ],
    experiences: [
      ...base.experiences,
      ...(input.experiences ?? []).map((item) => ({ company: item.company.trim(), position: t(item.position), fromDate: t(item.fromDate), toDate: t(item.toDate), description: t(item.description), reference: t(item.reference), referencePhone: t(item.referencePhone) }))
    ]
  };
}
