import type { RecordsInput } from "../employee-records/profile-data-split";
import { blocks, date, flag, groupCells, lookup, reject, type Cells } from "./profile-import-cells";
import { otherGroups } from "./profile-import-fields";

function range(row: Cells, start = "fromDate", end = "toDate") {
  if (row[start] && row[end] && row[start] > row[end]) reject("Ngày kết thúc trước ngày bắt đầu.");
}
function objectRows(c: Cells, key: string, group: string) {
  const mapped = groupCells(c, group);
  const fields = new Map(
    otherGroups[group].slice(1).map((pair) => {
      const [id, label] = pair.split(":");
      return [label.toLowerCase(), id];
    }),
  );
  const result = blocks(c[key], otherGroups[group][0]).map((row) => {
    const entry: Cells = {};
    for (const [label, v] of Object.entries(row)) {
      const id =
        fields.get(label.replace("mỗi quan hệ", "mối quan hệ")) ?? reject("Sai trường trong " + otherGroups[group][0]);
      let value = v;
      if (/Date$|^dependent(From|To)$/.test(id)) {
        if (id === "birthDate" && /^\d{4}$/.test(value)) value = "01/01/" + value;
        if (group === "education" && /^\d{1,2}\/\d{4}$/.test(value)) value = "01/" + value;
        value = date(value, label);
      }
      entry[id] = value;
    }
    return entry;
  });
  if (mapped) result.push(mapped);
  return result;
}
export function relatedRecords(c: Cells, fullName: string) {
  const input: RecordsInput = {};
  const bank = groupCells(c, "bank");
  if (bank) {
    if (!bank.accountNumber || !bank.bankName) reject("Nhập số tài khoản và tên ngân hàng.");
    input.bankAccounts = [
      {
        accountNumber: bank.accountNumber,
        bankName: bank.bankName,
        accountName: bank.accountName || fullName,
        bankBranch: bank.bankBranch,
      },
    ];
  }
  const family = objectRows(c, "family", "family");
  const relations = {
    father: "Bố",
    mother: "Mẹ",
    spouse: "Vợ/chồng",
    child: "Con",
    sibling: "Anh/chị/em",
    other: "Khác",
  };
  input.relatives = family.map((r) => {
    if (!r.fullName) reject("Nhập họ tên người thân.");
    range(r, "dependentFrom", "dependentTo");
    const relation = r.relation?.replace(/^(vợ|chồng)$/i, "spouse").replace(/^cha$/i, "father");
    return {
      fullName: r.fullName,
      relation: lookup(relation || "other", relations, "Mối quan hệ") as keyof typeof relations,
      birthDate: r.birthDate,
      identityNumber: r.identityNumber,
      phone: r.phone,
      taxCode: r.taxCode,
      occupation: r.occupation,
      permanentAddress: r.permanentAddress,
      temporaryAddress: r.temporaryAddress,
      currentAddress: r.currentAddress,
      isDependent: r.isDependent ? flag(r.isDependent, "Người phụ thuộc") : false,
      dependentFrom: r.dependentFrom,
      dependentTo: r.dependentTo,
      note: [r.issuedDate && "Ngày cấp CCCD: " + r.issuedDate, r.issuedPlace && "Nơi cấp CCCD: " + r.issuedPlace]
        .filter(Boolean)
        .join("; "),
    };
  });
  const degrees = objectRows(c, "degrees", "education");
  input.qualifications = degrees.map((r) => {
    range(r);
    return {
      kind: "education",
      name: r.level || r.major || r.institution || reject("Thiếu trình độ hoặc nơi đào tạo."),
      level: r.level,
      major: r.major,
      institution: r.institution,
      fromDate: r.fromDate,
      toDate: r.toDate,
      note: r.note,
    };
  });
  const certificates = blocks(c.certificates, "Chứng chỉ");
  for (const cert of certificates) {
    const from = cert["ngày hiệu lực"],
      to = cert["ngày hết hiệu lực"];
    if (from && to && date(from, "Ngày hiệu lực") > date(to, "Ngày hết hiệu lực"))
      reject("Chứng chỉ hết hạn trước ngày hiệu lực.");
    const name = cert["loại chứng chỉ"] || cert["id chứng chỉ"] || reject("Thiếu loại chứng chỉ.");
    input.qualifications.push({
      kind: "certificate",
      name,
      number: cert["số hiệu chứng chỉ"],
      institution: cert["đơn vị ban hành"],
      fromDate: from ? date(from, "Ngày hiệu lực") : undefined,
      expiryDate: to ? date(to, "Ngày hết hiệu lực") : undefined,
      note: Object.entries(cert)
        .filter(
          ([key]) =>
            ![
              "đính kèm",
              "ngày hiệu lực",
              "ngày hết hiệu lực",
              "số hiệu chứng chỉ",
              "loại chứng chỉ",
              "đơn vị ban hành",
            ].includes(key),
        )
        .map(([k, v]) => k + ": " + v)
        .join("; "),
    });
  }
  const exp = groupCells(c, "experience");
  if (exp) {
    range(exp);
    if (!exp.company) reject("Nhập công ty trong kinh nghiệm làm việc.");
    input.experiences = [{ ...exp, company: exp.company }];
  }
  const party = groupCells(c, "party");
  if (party) range(party);
  return { input, family, certificates, party };
}
