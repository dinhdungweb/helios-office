import { BadRequestException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { RelativeDto, QualificationDto, IdentityDocumentDto } from "../employee-records/employee-records.dto";
import { RECORD_PII_FIELDS as piiFields } from "../employee-records/employee-records.service";

const keys = {
  relative: [
    "relation",
    "fullName",
    "birthDate",
    "phone",
    "identityNumber",
    "taxCode",
    "isDependent",
    "permanentAddress",
    "temporaryAddress",
    "currentAddress",
    "dependentFrom",
    "dependentTo",
    "note",
  ],
  education: ["mode", "institution", "major", "level", "fromDate", "toDate", "attachmentFileId"],
  nationalId: ["number", "issuedDate", "issuedPlace"],
} as const;

type Section = keyof typeof keys;
export function isProfileRecord(field: string): field is Section {
  return Object.hasOwn(keys, field);
}

const labels: Record<string, string> = {
  relation: "Quan hệ",
  fullName: "Họ tên",
  birthDate: "Ngày sinh",
  phone: "Điện thoại",
  identityNumber: "CCCD",
  taxCode: "Mã số thuế",
  isDependent: "Phụ thuộc",
  permanentAddress: "Thường trú",
  temporaryAddress: "Tạm trú",
  currentAddress: "Chỗ ở hiện nay",
  dependentFrom: "Từ ngày",
  dependentTo: "Đến ngày",
  note: "Ghi chú",
  mode: "Hình thức đào tạo",
  attachmentFileId: "Đính kèm",
  institution: "Nơi đào tạo",
  major: "Chuyên ngành",
  level: "Trình độ",
  fromDate: "Từ ngày",
  toDate: "Đến ngày",
  number: "Số CMT/CC/CCCD",
  issuedDate: "Ngày cấp",
  issuedPlace: "Nơi cấp",
};
const relations: Record<string, string> = {
  father: "Bố",
  mother: "Mẹ",
  spouse: "Vợ / chồng",
  child: "Con",
  sibling: "Anh chị em",
  other: "Khác",
};
export function describeRecord(section: Section, text: string | null) {
  if (!text) return null;
  const data = JSON.parse(text);
  return keys[section]
    .flatMap((k) => {
      const value = data[k];
      if (value == null || value === "") return [];
      const shown =
        k === "attachmentFileId"
          ? "Có tệp"
          : typeof value === "boolean"
            ? value
              ? "Có"
              : "Không"
            : k === "relation"
              ? relations[value]
              : value;
      return [labels[k] + ": " + shown];
    })
    .join("\n");
}

function serialize(section: Section, row: Record<string, unknown>) {
  return JSON.stringify(
    Object.fromEntries(
      keys[section].map((k) => {
        const value = row[k];
        return [
          k,
          value instanceof Date
            ? value.toISOString().slice(0, 10)
            : (value ?? (k === "isDependent" ? false : null)),
        ];
      }),
    ),
  );
}

const dates = ["fromDate", "toDate", "dependentFrom", "dependentTo", "birthDate", "issuedDate"];
export async function validateProfileRecord(section: Section, input: string) {
  const invalid = () => new BadRequestException("Hãy kiểm tra thông tin, ngày tháng và các trường bắt buộc.");
  let row: Record<string, unknown>;
  try {
    row = JSON.parse(input);
  } catch {
    throw invalid();
  }
  if (!row || typeof row !== "object" || Array.isArray(row)) throw invalid();
  for (const [key, value] of Object.entries(row)) {
    if (!keys[section].some((k) => k === key)) throw invalid();
    if (value === null || value === "") {
      delete row[key];
      continue;
    }
    if (key === "isDependent" && typeof value === "boolean") continue;
    if (typeof value !== "string" || !value.trim()) throw invalid();
    row[key] = value.trim();
    if (dates.includes(key)) {
      const d = new Date(value + "T00:00:00Z");
      if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw invalid();
    }
  }
  if (row.fromDate && row.toDate && row.fromDate > row.toDate) throw invalid();
  if (row.dependentFrom && row.dependentTo && row.dependentFrom > row.dependentTo) throw invalid();
  if (
    section === "education" &&
    typeof row.mode === "string" &&
    (row.mode.length > 100 || /[;\n\r]/.test(row.mode))
  )
    throw invalid();
  const { mode, ...education } = row;
  const dto =
    section === "relative"
      ? plainToInstance(RelativeDto, row)
      : section === "education"
        ? plainToInstance(QualificationDto, {
            ...education,
            kind: "education",
            name: row.level || row.major || row.institution,
          })
        : plainToInstance(IdentityDocumentDto, { ...row, kind: "national_id" });
  if ((await validate(dto, { whitelist: true, forbidNonWhitelisted: true })).length) throw invalid();
  return serialize(section, row);
}

const modePrefix = "Hình thức đào tạo: ";
function educationMode(note: string | null) {
  return (
    note
      ?.split("; ")
      .find((p) => p.startsWith(modePrefix))
      ?.slice(modePrefix.length) || null
  );
}

// Check newly supplied files both when the request is opened and immediately before approval.
// A previously linked file may have been uploaded by HR. Keeping that link is allowed.
export async function checkEducationFile(
  tx: Prisma.TransactionClient,
  employeeId: string,
  uploader: string | null,
  before: string | null,
  proposed: string,
) {
  const old = before && JSON.parse(before).attachmentFileId;
  const row = JSON.parse(proposed);
  if (!row.attachmentFileId && old) row.attachmentFileId = old;
  if (row.attachmentFileId && row.attachmentFileId !== old) {
    const found =
      uploader &&
      (await tx.storedFile.findFirst({
        where: {
          id: row.attachmentFileId,
          ownerType: "Employee",
          ownerId: employeeId,
          purpose: "employee_certificate",
          status: "ready",
          deletedAt: null,
          uploadedById: uploader,
        },
        select: { id: true },
      }));
    if (!found) throw new BadRequestException("Minh chứng học tập không thuộc hồ sơ của bạn hoặc đã bị xóa.");
  }
  return serialize("education", row);
}

export async function currentRecord(
  tx: Prisma.TransactionClient,
  pii: PiiCipherService,
  employeeId: string,
  section: Section,
  id?: string,
) {
  if (!id) return null;
  if (section === "relative") {
    const r = await tx.employeeRelative.findFirst({ where: { id, employeeId } });
    if (r)
      return serialize(section, {
        ...r,
        identityNumber: pii.decryptOptional(r.identityNumber, piiFields.relativeIdentity),
        taxCode: pii.decryptOptional(r.taxCode, piiFields.relativeTax),
      });
  } else if (section === "education") {
    const r = await tx.employeeQualification.findFirst({ where: { id, employeeId, kind: "education" } });
    if (r)
      return serialize(section, {
        ...r,
        mode: educationMode(r.note),
        level: r.level || (![r.major, r.institution].includes(r.name) ? r.name : null),
      });
  } else {
    const r = await tx.employeeIdentityDocument.findFirst({ where: { id, employeeId, kind: "national_id" } });
    if (r) return serialize(section, { ...r, number: pii.decrypt(r.number, piiFields.document) });
  }
  throw new BadRequestException("Không tìm thấy bản ghi tương ứng trong hồ sơ của bạn.");
}

export async function applyRecord(
  tx: Prisma.TransactionClient,
  pii: PiiCipherService,
  employeeId: string,
  section: Section,
  input: string,
  id?: string,
) {
  const row = JSON.parse(await validateProfileRecord(section, input));
  const date = (s: string | null) => (s ? new Date(s + "T00:00:00Z") : null);
  if (section === "relative") {
    const data = {
      employeeId,
      fullName: row.fullName,
      relation: row.relation,
      birthDate: date(row.birthDate),
      phone: row.phone,
      permanentAddress: row.permanentAddress,
      temporaryAddress: row.temporaryAddress,
      currentAddress: row.currentAddress,
      isDependent: row.isDependent,
      dependentFrom: date(row.dependentFrom),
      dependentTo: date(row.dependentTo),
      note: row.note,
      identityNumber: pii.encryptOptional(row.identityNumber, piiFields.relativeIdentity),
      identityNumberLast4: row.identityNumber ? pii.last4(row.identityNumber) : null,
      taxCode: pii.encryptOptional(row.taxCode, piiFields.relativeTax),
      taxCodeLast4: row.taxCode ? pii.last4(row.taxCode) : null,
    };
    if (id) await tx.employeeRelative.update({ where: { id, employeeId }, data });
    else await tx.employeeRelative.create({ data });
  } else if (section === "education") {
    const prior = id
      ? await tx.employeeQualification.findFirstOrThrow({
          where: { id, employeeId, kind: "education" },
          select: { note: true },
        })
      : null;
    const notes = (prior?.note || "").split("; ").filter((p) => p && !p.startsWith(modePrefix));
    if (row.mode) notes.push(modePrefix + row.mode);
    const data = {
      employeeId,
      kind: "education",
      name: row.level || row.major || row.institution,
      attachmentFileId: row.attachmentFileId,
      note: notes.join("; ") || null,
      institution: row.institution,
      level: row.level,
      major: row.major,
      fromDate: date(row.fromDate),
      toDate: date(row.toDate),
    };
    if (id) await tx.employeeQualification.update({ where: { id, employeeId, kind: "education" }, data });
    else await tx.employeeQualification.create({ data });
  } else {
    const data = {
      employeeId,
      kind: "national_id",
      number: pii.encrypt(row.number, piiFields.document),
      numberLast4: pii.last4(row.number),
      numberIndex: pii.index(row.number, "national_id"),
      issuedDate: date(row.issuedDate),
      issuedPlace: row.issuedPlace,
    };
    if (id) await tx.employeeIdentityDocument.update({ where: { id, employeeId, kind: "national_id" }, data });
    else await tx.employeeIdentityDocument.create({ data });
  }
}
