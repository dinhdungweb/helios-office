// Phase 4 task 3: personal records of an employee (GET /employees/:id/records). Shared by the
// server loader and the client panels; numbers come back as { value, masked } — value is null when
// the viewer may not see the full number.

export type SensitiveValue = { value: string | null; masked: string | null };

export type RecordPermissions = { isSelf: boolean; canView: boolean; canManage: boolean; canViewSensitive: boolean; canManageSensitive: boolean };

type IdentityImages = {
  frontFileId?: string | null;
  frontFileName?: string | null;
  backFileId?: string | null;
  backFileName?: string | null;
};

export type IdentityDocument = IdentityImages & {
  id: string;
  kind: "national_id" | "passport" | "visa" | "work_permit";
  number: SensitiveValue;
  issuedDate: string | null;
  issuedPlace: string | null;
  expiryDate: string | null;
  subType: string | null;
};

export type BankAccount = { id: string; updatedAt?: string; bankName: string; bankBranch: string | null; accountName: string; accountNumber: SensitiveValue; isPrimary: boolean };

export type Relative = IdentityImages & {
  permanentAddress?: string | null;
  temporaryAddress?: string | null;
  currentAddress?: string | null;
  id: string;
  fullName: string;
  relation: "father" | "mother" | "spouse" | "child" | "sibling" | "other";
  birthDate: string | null;
  phone: string | null;
  occupation: string | null;
  identityNumber: SensitiveValue;
  taxCode: SensitiveValue;
  isDependent: boolean;
  dependentFrom: string | null;
  dependentTo: string | null;
  note: string | null;
};

export type Qualification = {
  attachmentFileId?: string | null;
  attachmentFileName?: string | null;
  certificateTypeId?:string|null;
  certificateTypeName?:string|null;
  id: string;
  kind: "education" | "certificate";
  name: string;
  institution: string | null;
  major: string | null;
  level: string | null;
  grade: string | null;
  number: string | null;
  fromDate: string | null;
  toDate: string | null;
  expiryDate: string | null;
  note: string | null;
};

export type Experience = { id: string; company: string; position: string | null; fromDate: string | null; toDate: string | null; description: string | null; reference: string | null; referencePhone: string | null };

export type EmployeeRecords = {
  permissions: RecordPermissions;
  identity: { taxCode: SensitiveValue; socialInsuranceNumber: SensitiveValue; documents: IdentityDocument[] };
  bankAccounts: BankAccount[];
  relatives: Relative[];
  qualifications: Qualification[];
  experiences: Experience[];
};

export const IDENTITY_KIND_LABEL: Record<IdentityDocument["kind"], string> = { national_id: "CCCD / CMND", passport: "Hộ chiếu", visa: "Visa", work_permit: "Giấy phép lao động" };
export const RELATION_LABEL: Record<Relative["relation"], string> = { father: "Bố", mother: "Mẹ", spouse: "Vợ / chồng", child: "Con", sibling: "Anh chị em", other: "Khác" };
export const QUALIFICATION_KIND_LABEL: Record<Qualification["kind"], string> = { education: "Học vấn", certificate: "Chứng chỉ" };

// Full number when allowed, else "•••• 1234", else a dash.
export function shown(value: SensitiveValue | null | undefined) {
  return value?.value ?? value?.masked ?? "—";
}

export function formatDay(value: string | null | undefined) {
  if (!value) return "—";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}
