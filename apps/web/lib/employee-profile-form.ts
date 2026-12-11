// Phase 4 task 6: reads the "Thêm hồ sơ" form. Personal numbers and the repeated rows (bank accounts,
// relatives, education…) become structured `records`, stored encrypted by the API; they never go
// into profileData. Kept apart from the server action so it can be checked on its own.

// Personal numbers and repeated rows go to `records` (stored encrypted, Phase 4 task 6), never to profileData.
export const RECORD_FIELDS = new Set([
  "taxCode", "socialInsuranceNumber",
  "identityNumber", "identityIssuedDate", "identityIssuedPlace",
  "passportNumber", "passportType", "passportIssuedDate", "passportExpiredDate", "passportIssuedPlace"
]);
export const ROW_FIELD = /^(\w+)\[(\d+)\]\[(\w+)\]$/;

export type Row = Record<string, string>;

// `bank[3][accountNumber]` → rows.bank = [{ accountNumber }], in the order the rows were added; rows
// left empty are dropped.
export function readRows(formData: FormData) {
  const groups = new Map<string, Map<number, Row>>();
  for (const [key, rawValue] of formData.entries()) {
    const match = ROW_FIELD.exec(key);
    if (!match || typeof rawValue !== "string") continue;
    const value = rawValue.trim();
    if (!value || value === "none") continue;
    const [, group, rowId, field] = match;
    const rows = groups.get(group) ?? new Map<number, Row>();
    const row = rows.get(Number(rowId)) ?? {};
    row[field] = value;
    rows.set(Number(rowId), row);
    groups.set(group, rows);
  }
  const rows = (group: string) => [...(groups.get(group)?.entries() ?? [])].sort(([a], [b]) => a - b).map(([, row]) => row);
  return rows;
}

const note = (parts: [string, string | undefined][]) => parts.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`).join("; ") || undefined;

export function readRecords(formData: FormData, rows: (group: string) => Row[], fullName: string) {
  const text = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" && value.trim() && value.trim() !== "none" ? value.trim() : undefined;
  };
  const identityDocuments = [
    text("identityNumber") ? { kind: "national_id", number: text("identityNumber")!, issuedDate: text("identityIssuedDate"), issuedPlace: text("identityIssuedPlace") } : null,
    text("passportNumber")
      ? { kind: "passport", number: text("passportNumber")!, subType: text("passportType"), issuedDate: text("passportIssuedDate"), expiryDate: text("passportExpiredDate"), issuedPlace: text("passportIssuedPlace") }
      : null,
    ...rows("workPermit").filter((row) => row.number).map((row) => ({ kind: "work_permit", number: row.number, issuedDate: row.issuedDate, expiryDate: row.expiryDate })),
    ...rows("visa").filter((row) => row.number).map((row) => ({ kind: "visa", number: row.number, issuedDate: row.issuedDate, expiryDate: row.expiryDate }))
  ].filter(Boolean);

  const bankAccounts = rows("bank")
    .filter((row) => row.accountNumber)
    .map((row) => {
      if (!row.bankName) throw new Error("Chọn ngân hàng cho số tài khoản đã nhập.");
      return { accountNumber: row.accountNumber, accountName: row.accountName ?? fullName, bankName: row.bankName, bankBranch: row.bankBranch };
    });

  const relatives = rows("family")
    // "Người phụ thuộc" defaults to "no", so an untouched row still sends it.
    .filter((row) => Object.keys(row).some((key) => key !== "isDependent"))
    .map((row) => {
      if (!row.fullName) throw new Error("Nhập họ tên cho từng người thân đã thêm.");
      return {
        fullName: row.fullName,
        relation: row.relation ?? "other",
        birthDate: row.birthDate,
        phone: row.phone,
        occupation: row.occupation,
        identityNumber: row.identityNumber,
        taxCode: row.taxCode,
        isDependent: row.isDependent === "yes",
        dependentFrom: row.dependentFrom,
        dependentTo: row.dependentTo,
        note: note([["Ngày cấp CCCD", row.identityIssuedDate], ["Nơi cấp CCCD", row.identityIssuedPlace]])
      };
    });

  const qualifications = [
    ...rows("study").filter((row) => row.level || row.major || row.institution).map((row) => ({
      kind: "education",
      name: row.level ?? row.major ?? row.institution,
      level: row.level,
      major: row.major,
      institution: row.institution,
      fromDate: row.fromDate,
      toDate: row.toDate,
      note: note([["Hình thức đào tạo", row.mode]])
    })),
    ...rows("certificate").filter((row) => row.type || row.number || row.issuer).map((row) => ({
      kind: "certificate",
      name: row.type ?? row.number ?? "Chứng chỉ",
      ...(row.typeId?{certificateTypeId:row.typeId}:{}),
      number: row.number,
      institution: row.issuer,
      fromDate: row.fromDate,
      expiryDate: row.expiryDate,
      note: note([["Phiên bản", row.version], ["Lần phát hành", row.issueRound]])
    }))
  ];

  const experiences = rows("experience")
    .filter((row) => Object.keys(row).length)
    .map((row) => {
      if (!row.company) throw new Error("Nhập tên công ty cho từng dòng kinh nghiệm đã thêm.");
      return { company: row.company, position: row.position, fromDate: row.fromDate, toDate: row.toDate, description: row.description, reference: row.reference, referencePhone: row.referencePhone };
    });

  return { identityDocuments, taxCode: text("taxCode"), bankAccounts, relatives, qualifications, experiences };
}

