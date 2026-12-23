import type { Prisma } from "@prisma/client";
import { normalizePiiNumber, type PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RECORD_PII_FIELDS as F } from "../employee-records/employee-records.service";
import { validateIdentityPictures } from "../employee-records/employee-record-files";
import { groupCells, reject, type Cells } from "./profile-import-cells";

export const mask = (text: string) => "••••" + (text.length > 4 ? text.slice(-4) : "");
export function documentGroups(c: Cells) {
  return [
    {
      kind: "national_id",
      prefix: "identity",
      number: c.identityNumber,
      issuedDate: c.identityIssuedDate,
      issuedPlace: c.identityIssuedPlace,
      frontFileId: c.identityFront,
      backFileId: c.identityBack,
    },
    {
      kind: "passport",
      prefix: "passport",
      number: c.passportNumber,
      issuedDate: c.passportIssuedDate,
      issuedPlace: c.passportIssuedPlace,
      expiryDate: c.passportExpiredDate,
      subType: c.passportType,
      frontFileId: c.passportImage,
    },
    ...["visa", "work_permit"].flatMap((kind) => {
      const data = groupCells(c, kind);
      return data
        ? [
            {
              prefix: "other:" + kind + ":",
              kind,
              number: data.number,
              issuedDate: data.issuedDate,
              expiryDate: data.expiryDate,
            },
          ]
        : [];
    }),
  ] as Array<{
    kind: "national_id" | "passport" | "visa" | "work_permit";
    prefix: string;
    number?: string;
    issuedDate?: string;
    expiryDate?: string;
    issuedPlace?: string;
    subType?: string;
    frontFileId?: string;
    backFileId?: string;
  }>;
}
export async function documents(
  db: Prisma.TransactionClient,
  pii: PiiCipherService,
  user: AuthenticatedUser,
  id: string | undefined,
  c: Cells,
  write = false,
  pictures: string[] = [],
) {
  const before: Cells = {},
    fingerprints: string[] = [];
  if (c.taxCode) {
    const number = normalizePiiNumber(c.taxCode);
    if (!number) reject("Mã số thuế không hợp lệ.");
    const taxCodeIndex = pii.index(number, "tax_code");
    const match = await db.employee.findUnique({ where: { taxCodeIndex }, select: { id: true } });
    if (match && match.id !== id) reject("Mã số thuế thuộc hồ sơ khác.");
    const old = id ? await db.employee.findUnique({ where: { id }, select: { taxCode: true } }) : null;
    if (old?.taxCode) before.taxCode = pii.decrypt(old.taxCode, F.taxCode);
    fingerprints.push(taxCodeIndex);
    if (write && id && !match)
      await db.employee.update({
        where: { id },
        data: { taxCodeIndex, taxCode: pii.encrypt(number, F.taxCode), taxCodeLast4: pii.last4(number) },
      });
  }
  for (const { kind, prefix, number, ...input } of documentGroups(c)) {
    const withImage=kind==="national_id"?(pictures.includes("identityFront")||pictures.includes("identityBack")):kind==="passport"&&pictures.includes("passportImage");
    if (!number && !withImage && !Object.values(input).some(Boolean)) continue;
    const existing = id ? await db.employeeIdentityDocument.findMany({ where: { employeeId: id, kind } }) : [];
    const normalized = number && normalizePiiNumber(number);
    if (number && !normalized) reject("Số giấy tờ không hợp lệ.");
    const index = normalized ? pii.index(normalized, kind) : null;
    const matched = index
      ? await db.employeeIdentityDocument.findUnique({ where: { kind_numberIndex: { kind, numberIndex: index } } })
      : null;
    if (matched && matched.employeeId !== id) reject("Số giấy tờ đã thuộc hồ sơ khác.");
    if (!matched && existing.length > 1) reject("Có nhiều giấy tờ cùng loại. Điền số khớp giấy tờ cần sửa.");
    const current = matched ?? existing[0];
    if (normalized && !matched && (current?.frontFileId || current?.backFileId))
      reject("Giấy tờ cũ có ảnh đính kèm. Đổi số tại hồ sơ để kiểm tra lại ảnh.");
    if (!normalized && !current) reject("Nhập số giấy tờ trước khi bổ sung thông tin.");
    const value = normalized || pii.decrypt(current.number, F.document);
    fingerprints.push(pii.index(value, kind));
    const data = {
      ...input,
      issuedDate: input.issuedDate ? new Date(input.issuedDate) : undefined,
      expiryDate: input.expiryDate ? new Date(input.expiryDate) : undefined,
    };
    const from = data.issuedDate ?? current?.issuedDate,
      to = data.expiryDate ?? current?.expiryDate;
    if (from && to && from > to) reject("Ngày hết hạn trước ngày cấp giấy tờ.");
    if (input.frontFileId || input.backFileId) await validateIdentityPictures(db, user, id ?? "", input, kind);
    if (current) {
      const name = (suffix: string) =>
        prefix + (prefix.endsWith(":") ? suffix[0].toLowerCase() + suffix.slice(1) : suffix);
      before[name("Number")] = pii.decrypt(current.number, F.document);
      if (current.issuedDate) before[name("IssuedDate")] = current.issuedDate.toISOString().slice(0, 10);
      if (current.expiryDate)
        before[name(kind === "passport" ? "ExpiredDate" : "ExpiryDate")] = current.expiryDate
          .toISOString()
          .slice(0, 10);
      if (current.issuedPlace) before[name("IssuedPlace")] = current.issuedPlace;
      if (current.subType) before.passportType = current.subType;
      if (current.frontFileId) before[kind === "passport" ? "passportImage" : "identityFront"] = current.frontFileId;
      if (current.backFileId) before.identityBack = current.backFileId;
    }
    if (write && id) {
      const record = {
        ...data,
        number: pii.encrypt(value, F.document),
        numberIndex: pii.index(value, kind),
        numberLast4: pii.last4(value),
      };
      if (current) await db.employeeIdentityDocument.update({ where: { id: current.id }, data: record });
      else await db.employeeIdentityDocument.create({ data: { ...record, employeeId: id, kind } });
    }
  }
  return { before, fingerprints };
}
