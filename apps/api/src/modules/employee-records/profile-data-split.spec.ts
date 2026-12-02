import { redactDeep, redactEmployee } from "../employees/employee-redaction";
import { plainSensitiveKeys } from "./profile-data-migration";
import { MOVED_PROFILE_KEYS, hasMovableProfileData, readDate, splitFromRecords, splitProfileData } from "./profile-data-split";

const isEncrypted = (value: unknown) => typeof value === "string" && value.startsWith("pii:");

// What the old create form sent (apps/web/lib/employee-profile-actions.ts readProfileData).
const OLD_FORM = {
  gender: "male",
  bloodType: "O",
  permanentAddress: "12 Lý Thường Kiệt",
  identityNumber: "079 203 004 567",
  identityIssuedDate: "2021-04-10",
  identityIssuedPlace: "Cục Cảnh sát QLHC",
  passportType: "ordinary",
  passportNumber: "C1234567",
  passportExpiredDate: "15/06/2031",
  taxCode: "8012345678",
  bankAccountNumber: "0123-456-789",
  bankAccountName: "LE MINH KHANG",
  bankName: "Vietcombank",
  familyRelation: "Mẹ",
  familyName: "Nguyễn Thị Lan",
  familyBirthDate: "1970-02-03",
  familyIdentity: "079170001234",
  familyIdentityDate: "2020-01-01",
  familyDependent: "yes",
  familyTaxCode: "8099999999",
  studyFrom: "09/2015",
  studyTo: "2019-06",
  studyLevel: "Đại học",
  studyMajor: "Quản trị kinh doanh",
  studyPlace: "ĐH Kinh tế",
  studyType: "Chính quy",
  experienceCompany: "Công ty A",
  experiencePosition: "Nhân viên",
  experienceFrom: "2019-07-01",
  compensationType: "salary",
  compensationAmount: "15.000.000",
  onboardingItem1: true,
  isDigitalContract: false
};

describe("splitProfileData (Phase 4 task 6)", () => {
  it("moves every personal key out and keeps the rest", () => {
    const split = splitProfileData(OLD_FORM);
    expect(split.rest).toEqual({ gender: "male", bloodType: "O", permanentAddress: "12 Lý Thường Kiệt", onboardingItem1: true, isDigitalContract: false });
    expect(plainSensitiveKeys(split.rest)).toEqual([]);
    expect(split.identityDocuments).toEqual([
      { kind: "national_id", number: "079203004567", issuedDate: "2021-04-10", issuedPlace: "Cục Cảnh sát QLHC", expiryDate: null, subType: null },
      { kind: "passport", number: "C1234567", issuedDate: null, issuedPlace: null, expiryDate: "2031-06-15", subType: "ordinary" }
    ]);
    expect(split.taxCode).toBe("8012345678");
    expect(split.bankAccounts).toEqual([{ bankName: "Vietcombank", bankBranch: null, accountName: "LE MINH KHANG", accountNumber: "0123456789", isPrimary: true }]);
    expect(split.relatives[0]).toMatchObject({ fullName: "Nguyễn Thị Lan", relation: "mother", identityNumber: "079170001234", taxCode: "8099999999", isDependent: true, note: "Ngày cấp CCCD: 2020-01-01" });
    expect(split.qualifications[0]).toMatchObject({ kind: "education", name: "Đại học", fromDate: "2015-09-01", toDate: "2019-06-01", note: "Hình thức đào tạo: Chính quy" });
    expect(split.experiences[0]).toMatchObject({ company: "Công ty A", fromDate: "2019-07-01" });
    expect(split.compensation).toEqual({ raw: "15.000.000", encrypted: null, amount: 15000000, type: "salary", form: null, startDate: null, note: null });
    expect(split.problems).toEqual([]);
  });

  it("zips repeated rows and reports uneven ones", () => {
    const split = splitProfileData({ bankAccountNumber: ["111222333", "444555666"], bankName: ["VCB"], bankAccountName: ["A", "B"] });
    expect(split.bankAccounts.map((account) => [account.bankName, account.accountNumber, account.isPrimary])).toEqual([
      ["VCB", "111222333", true],
      ["Chưa rõ", "444555666", false]
    ]);
    expect(split.problems.some((problem) => problem.startsWith("Ngân hàng: các cột có số dòng khác nhau"))).toBe(true);
  });

  it("reports what it cannot read without quoting the numbers", () => {
    const split = splitProfileData({ identityNumber: "079203004567", identityIssuedDate: "31/02/2020", familyIdentity: "079170001234", familyPhone: "0901", compensationAmount: "mười triệu" });
    expect(split.identityDocuments[0].issuedDate).toBeNull();
    expect(split.relatives).toEqual([]);
    expect(split.compensation).toMatchObject({ raw: "mười triệu", amount: null });
    expect(split.problems).toHaveLength(3);
    expect(split.problems.join(" ")).not.toContain("079");
  });

  it("an untouched form row (only the dependent default) creates nothing", () => {
    const split = splitProfileData({ familyDependent: "no", gender: "female" });
    expect(split.relatives).toEqual([]);
    expect(split.problems).toEqual([]);
    expect(split.rest).toEqual({ gender: "female" });
  });

  it("moves an amount task 6 encrypted in place, and nothing once it is gone", () => {
    const encrypted = { gender: "male", compensationType: "salary", compensationStartDate: "2025-01-01", compensationAmount: "pii:v1:k:iv:tag:ct", _migratedAt: "2026-11-30T00:00:00.000Z" };
    expect(hasMovableProfileData(encrypted, isEncrypted)).toBe(true);
    expect(splitProfileData(encrypted).compensation).toMatchObject({ raw: null, encrypted: "pii:v1:k:iv:tag:ct", amount: null, startDate: "2025-01-01" });
    const migrated = { gender: "male", compensationType: "salary", compensationUnreadable: "pii:v1:k:iv:tag:ct", _migratedAt: "2026-11-30T00:00:00.000Z" };
    expect(hasMovableProfileData(migrated, isEncrypted)).toBe(false);
    expect(hasMovableProfileData(OLD_FORM, isEncrypted)).toBe(true);
    expect(MOVED_PROFILE_KEYS).toContain("experienceCompany");
  });

  it("reads the date shapes people typed", () => {
    const problems: string[] = [];
    expect(["2024-03-05", "5/3/2024", "03/2024", "2024-3", "05.03.2024"].map((value) => readDate(value, "x", problems))).toEqual(["2024-03-05", "2024-03-05", "2024-03-01", "2024-03-01", "2024-03-05"]);
    expect(readDate("hôm qua", "x", problems)).toBeNull();
    expect(problems).toHaveLength(1);
  });
});

describe("redactEmployee", () => {
  it("drops encrypted columns, blind indexes and personal profileData keys", () => {
    const row = { id: "e1", fullName: "A", taxCode: "pii:v1:a:b:c:d", taxCodeIndex: "abc", taxCodeLast4: "5678", socialInsuranceIndex: "x", profileData: { gender: "male", identityNumber: "079203004567", compensationAmount: "pii:v1:a:b:c:d" } };
    expect(redactEmployee(row)).toEqual({ id: "e1", fullName: "A", taxCodeLast4: "5678", profileData: { gender: "male" } });
  });

  it("redacts nested rows and keeps dates", () => {
    const at = new Date("2026-11-30T00:00:00.000Z");
    const value = redactDeep({ employee: { id: "e1", startDate: at, taxCodeIndex: "x", profileData: { taxCode: "1", gender: "male" }, manager: { id: "e2", socialInsuranceIndex: "y", profileData: { bankAccountNumber: "9" } } } });
    expect(value).toEqual({ employee: { id: "e1", startDate: at, profileData: { gender: "male" }, manager: { id: "e2", profileData: {} } } });
    expect(value.employee.startDate).toBeInstanceOf(Date);
  });
});

describe("splitFromRecords (create form)", () => {
  it("normalizes the typed records and keeps what profileData already gave", () => {
    const split = splitFromRecords(
      {
        identityDocuments: [{ kind: "work_permit", number: "gp-001 22", expiryDate: "2027-01-01" }],
        taxCode: "801.234.5678",
        bankAccounts: [{ bankName: "VCB", accountName: "A", accountNumber: "0123 456 789" }, { bankName: "BIDV", accountName: "A" }],
        relatives: [{ fullName: " Lan ", relation: "mother", occupation: "Giáo viên", identityNumber: "079 170 001 234", isDependent: true }],
        experiences: [{ company: "Công ty A" }]
      },
      splitProfileData({ identityNumber: "079203004567", gender: "male" })
    );
    expect(split.identityDocuments.map((document) => [document.kind, document.number])).toEqual([["national_id", "079203004567"], ["work_permit", "GP00122"]]);
    expect(split.taxCode).toBe("8012345678");
    expect(split.bankAccounts).toEqual([{ bankName: "VCB", bankBranch: null, accountName: "A", accountNumber: "0123456789", isPrimary: true }]);
    expect(split.relatives[0]).toMatchObject({ fullName: "Lan", occupation: "Giáo viên", identityNumber: "079170001234", isDependent: true });
    expect(split.experiences).toHaveLength(1);
    expect(split.rest).toEqual({ gender: "male" });
  });
});
