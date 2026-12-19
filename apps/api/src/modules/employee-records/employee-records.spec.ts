import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { BankAccountsDto, IdentityDocumentDto, RelativeDto, QualificationDto } from "./employee-records.dto";
import { splitFromRecords } from "./profile-data-split";
import { randomUUID } from "node:crypto";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { EmployeeRecordsService } from "./employee-records.service";

// Phase 4 task 3 (HR-23 → HR-26, HR-37; docs/design/employee-profile-contract.md §6.4, §11).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely typed in-memory test double
type Row = Record<string, any>;

const users = {
  staff: { account: { id: "acc-staff", employeeId: "staff", adminRole: "user" } },
  hr: { account: { id: "acc-hr", employeeId: "hr", adminRole: "user" } },
  hrSensitive: { account: { id: "acc-hrs", employeeId: "hrs", adminRole: "user" } },
  outsider: { account: { id: "acc-out", employeeId: "out", adminRole: "user" } }
} as const;

// Grants per account: hr may see and manage employees of "sales"; hrs also their numbers.
const grants: Record<string, string[]> = {
  "acc-hr": ["employees.department.manage"],
  "acc-hrs": ["employees.department.manage", "permission.employees-sensitive.view", "permission.employees-sensitive.manage"],
  "acc-staff": [],
  "acc-out": []
};

function setup() {
  let seq = 0;
  const db: Record<string, Row[]> = {
    employee: [{ id: "staff", departmentId: "sales", taxCode: null, taxCodeLast4: null, taxCodeIndex: null, socialInsuranceNumber: null, socialInsuranceLast4: null, socialInsuranceIndex: null }, { id: "other", departmentId: "sales" }],
    employeeIdentityDocument: [],
    employeeBankAccount: [],
    employeeRelative: [],
    employeeQualification: [],
    employeeExperience: [],
    auditLog: []
  };
  const unique = (table: string, row: Row) => {
    if (table === "employeeIdentityDocument" && db[table].some((other) => other.id !== row.id && other.kind === row.kind && other.numberIndex === row.numberIndex)) throw new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "x" });
    if (table === "employee" && row.taxCodeIndex && db[table].some((other) => other.id !== row.id && other.taxCodeIndex === row.taxCodeIndex)) throw new Prisma.PrismaClientKnownRequestError("dup", { code: "P2002", clientVersion: "x" });
  };
  const match = (row: Row, where: Row = {}) =>
    Object.entries(where).every(([key, value]) => (value && typeof value === "object" && "notIn" in value ? !value.notIn.includes(row[key]) : row[key] === value));
  const model = (table: string) => ({
    findUnique: async ({ where }: Row) => db[table].find((row) => row.id === where.id) ?? null,
    findUniqueOrThrow: async ({ where }: Row) => db[table].find((row) => row.id === where.id)!,
    findMany: async ({ where }: Row = {}) => db[table].filter((row) => match(row, where)),
    create: async ({ data }: Row) => {
      const row = { id: `${table}-${++seq}`, createdAt: new Date(), updatedAt: new Date(), ...data };
      unique(table, row);
      db[table].push(row);
      return row;
    },
    update: async ({ where, data }: Row) => {
      const row = db[table].find((item) => item.id === where.id)!;
      const next = { ...row, ...Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined)) };
      unique(table, next);
      Object.assign(row, next);
      return row;
    },
    delete: async ({ where }: Row) => {
      db[table] = db[table].filter((row) => row.id !== where.id);
    },
    deleteMany: async ({ where }: Row) => {
      db[table] = db[table].filter((row) => !match(row, where));
    }
  });
  const prisma: Row = Object.fromEntries(Object.keys(db).map((table) => [table, model(table)]));
  prisma.$queryRaw = jest.fn(async (_sql: unknown, employeeId: string) => db.employee.filter(row => row.id === employeeId));
  prisma.$transaction = async (run: (tx: Row) => unknown) => run(prisma);
  const dataScope = {
    grantsFor: async (accountId: string, keys: readonly string[]) => (grants[accountId] ?? []).filter((key) => keys.includes(key)),
    resolve: async () => ({ level: "department", departmentIds: ["sales"], employeeIds: [] })
  };
  const pii = new PiiCipherService({ get: () => undefined } as never);
  pii.onModuleInit();
  const service = new EmployeeRecordsService(prisma as never, dataScope as never, { contextFields: () => ({}) } as never, pii);
  return { service, db, prisma };
}

describe("EmployeeRecordsService — who sees what (§6.4)", () => {
  it("stores numbers encrypted and shows them to the person and to sensitive-data HR only", async () => {
    const { service, db } = setup();
    await service.addIdentityDocument(users.hrSensitive as never, "staff", { kind: "national_id", number: "001203004567", issuedPlace: "Cục CS QLHC" });
    await service.setTaxInsurance(users.hrSensitive as never, "staff", { taxCode: "8012345678" });

    expect(JSON.stringify(db.employeeIdentityDocument)).not.toContain("001203004567");
    expect(JSON.stringify(db.employee)).not.toContain("8012345678");
    // The audit log keeps the last 4 digits only.
    expect(JSON.stringify(db.auditLog)).not.toContain("001203004567");
    expect(JSON.stringify(db.auditLog)).not.toContain("8012345678");

    const own = await service.identity(users.staff as never, "staff");
    expect(own.documents[0].number).toEqual({ value: "001203004567", masked: "•••• 4567" });
    const hr = await service.identity(users.hr as never, "staff");
    expect(hr.documents[0].number).toEqual({ value: null, masked: "•••• 4567" });
    expect(hr.taxCode).toEqual({ value: null, masked: "•••• 5678" });
    const sensitive = await service.identity(users.hrSensitive as never, "staff");
    expect(sensitive.taxCode.value).toBe("8012345678");
  });

  it("records who saw someone else's numbers in full, not the person themselves", async () => {
    const { service, db } = setup();
    await service.records(users.staff as never, "staff");
    await service.records(users.hr as never, "staff");
    expect(db.auditLog.filter((row) => row.action === "employee_sensitive.view")).toHaveLength(0);
    await service.records(users.hrSensitive as never, "staff");
    expect(db.auditLog.filter((row) => row.action === "employee_sensitive.view")).toEqual([expect.objectContaining({ actorId: "hrs", entityId: "staff" })]);
  });

  it("hides the profile from people without access and refuses changes without the right permission", async () => {
    const { service } = setup();
    await expect(service.records(users.outsider as never, "staff")).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.addIdentityDocument(users.hr as never, "staff", { kind: "passport", number: "B1234567" })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.addIdentityDocument(users.staff as never, "staff", { kind: "passport", number: "B1234567" })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.addQualification(users.staff as never, "staff", { kind: "education", name: "Cử nhân" })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.addQualification(users.hr as never, "staff", { kind: "education", name: "Cử nhân" })).resolves.toHaveProperty("id");
  });
});

describe("HR-04 employee-specific file links", () => {
  function fixture() {
    const { service, db, prisma } = setup();
    const files: Row[] = [];
    const find = ({ where }: Row) => files.filter(file =>
      Object.entries(where).every(([key, value]) => key === "id" ? where.id.in.includes(file.id) : file[key] === value)
    );
    prisma.storedFile = {
      findMany: jest.fn(find),
      count: jest.fn(args => find(args).length)
    };
    const upload = (name: string, fields: Row = {}) => {
      const id = randomUUID();
      files.push({
        id, status: "ready", purpose: "employee_record_image", ownerType: "Employee",
        ownerId: "staff", fileName: name, uploadedById: "acc-hrs", ...fields
      });
      return id;
    };
    return { service, db, upload, prisma, user: users.hrSensitive as never };
  }

  it("keeps front, back and passport separate and redacts file identifiers like the identity number", async () => {
    const { service, user, upload, prisma } = fixture();
    const frontFileId = upload("Mặt trước.jpg");
    const backFileId = upload("Mặt sau.jpg");
    const passport = upload("Hộ chiếu.png");
    const { id } = await service.addIdentityDocument(user, "staff", { kind: "national_id", number: "QA-660", frontFileId, backFileId });
    await service.addIdentityDocument(user, "staff", { kind: "passport", number: "QA-661", frontFileId: passport });
    const limited = await service.identity(users.hr as never, "staff");
    expect(limited.documents[0]).toMatchObject({ frontFileId: null, frontFileName: null, backFileId: null, backFileName: null });
    expect(prisma.storedFile.findMany).not.toHaveBeenCalled();
    const full = await service.identity(users.staff as never, "staff");
    expect(full.documents[0]).toMatchObject({ frontFileId, backFileId, frontFileName: "Mặt trước.jpg", backFileName: "Mặt sau.jpg" });
    expect(full.documents[1]).toMatchObject({ frontFileId: passport, frontFileName: "Hộ chiếu.png", backFileId: null });
    await service.updateIdentityDocument(user, "staff", id, { backFileId: null });
    expect((await service.identity(user, "staff")).documents[0]).toMatchObject({ frontFileId, backFileId: null, backFileName: null });
    await expect(service.addIdentityDocument(user, "staff", {
      kind: "passport", number: "QA-662", backFileId
    })).rejects.toThrow(BadRequestException);
  });

  it("roundtrips three relative addresses and independent images, supports partial clears and protects sensitive data in audit", async () => {
    const { service, user, db, upload } = fixture();
    const addresses = { permanentAddress: "QA thường trú", temporaryAddress: "QA tạm trú", currentAddress: "QA hiện tại" };
    const relative = { fullName: "QA Người thân", relation: "other" as const, ...addresses };
    expect(splitFromRecords({ relatives: [relative] }).relatives[0]).toMatchObject(addresses);
    const frontFileId = upload("1.png");
    const backFileId = upload("2.png");
    const { id } = await service.addRelative(user, "staff", { ...relative, frontFileId, backFileId });
    expect((await service.relatives(user, "staff"))[0]).toMatchObject({ ...addresses, frontFileId, backFileId, backFileName: "2.png" });
    expect((await service.relatives(users.hr as never, "staff"))[0]).toMatchObject({
      permanentAddress: null, temporaryAddress: null, currentAddress: null, frontFileId: null, backFileName: null
    });
    await service.updateRelative(user, "staff", id, { temporaryAddress: "", currentAddress: null, frontFileId: null });
    expect((await service.relatives(users.staff as never, "staff"))[0]).toMatchObject({
      permanentAddress: addresses.permanentAddress, currentAddress: null, temporaryAddress: null, frontFileId: null, backFileId
    });
    for (const value of Object.values(addresses)) expect(JSON.stringify(db.auditLog)).not.toContain(value);
  });

  it("only changes the attachment on the selected certificate", async () => {
    const { service, user, upload } = fixture();
    const attach = (name: string) => upload(name, { purpose: "employee_certificate" });
    const a = await service.addQualification(user, "staff", { kind: "certificate", name: "QA A", attachmentFileId: attach("A.pdf") });
    const second = attach("B.pdf");
    await service.addQualification(user, "staff", { kind: "certificate", name: "QA B", attachmentFileId: second });
    await service.updateQualification(user, "staff", a.id, { attachmentFileId: attach("A2.pdf") });
    expect((await service.qualifications(user, "staff")).map(row => row.attachmentFileName)).toEqual(["A2.pdf", "B.pdf"]);
    await service.updateQualification(user, "staff", a.id, { attachmentFileId: null });
    expect((await service.qualifications(user, "staff")).map(row => row.attachmentFileId)).toEqual([null, second]);
  });

  it.each([
    { ownerId: "other" }, { ownerType: "Contract" }, { status: "deleted" }, { status: "pending" },
    { purpose: "employee_document" }, { purpose: "employee_avatar" }, { uploadedById: "someone-else" }
  ])("rejects mismatched, inactive or unowned uploads before writing (%p)", async fields => {
    const { service, user, db, upload } = fixture();
    const frontFileId = upload("private.png", fields);
    await expect(service.addRelative(user, "staff", { fullName: "QA", relation: "other", frontFileId })).rejects.toThrow(BadRequestException);
    expect(db.employeeRelative).toHaveLength(0);
    expect(db.auditLog).toHaveLength(0);
  });

  it("validates the new fields on the API and rejects invalid ids, oversized addresses and duplicate image slots", async () => {
    const fields = { fullName: "QA", relation: "other", permanentAddress: "A", frontFileId: randomUUID(), backFileId: null };
    expect(validateSync(plainToInstance(RelativeDto, fields), { whitelist: true, forbidNonWhitelisted: true })).toEqual([]);
    expect(validateSync(plainToInstance(RelativeDto, { ...fields, currentAddress: "a".repeat(513) }))).toHaveLength(1);
    expect(validateSync(plainToInstance(IdentityDocumentDto, { kind: "national_id", number: "QA-123", frontFileId: "foo" }))).toHaveLength(1);
    expect(validateSync(plainToInstance(QualificationDto, { kind: "certificate", name: "QA", attachmentFileId: "foo" }))).toHaveLength(1);
    const { service, user, upload } = fixture();
    const file = upload("same.png");
    await expect(service.addRelative(user, "staff", {
      fullName: "QA", relation: "other", frontFileId: file, backFileId: file
    })).rejects.toThrow(BadRequestException);
  });
});

describe("EmployeeRecordsService — records", () => {
  it("refuses an identity number or tax code already on another profile, however it is written", async () => {
    const { service } = setup();
    await service.addIdentityDocument(users.hrSensitive as never, "staff", { kind: "national_id", number: "001203004567" });
    await expect(service.addIdentityDocument(users.hrSensitive as never, "other", { kind: "national_id", number: "001 203 004 567" })).rejects.toBeInstanceOf(ConflictException);
    await expect(service.addIdentityDocument(users.hrSensitive as never, "other", { kind: "passport", number: "001203004567" })).resolves.toHaveProperty("id");
    await service.setTaxInsurance(users.hrSensitive as never, "staff", { taxCode: "8012345678" });
    await expect(service.setTaxInsurance(users.hrSensitive as never, "other", { taxCode: "8012-345-678" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("checks optional version envelopes and rejects null, malformed or oversized lists", () => {
    const version = { id: "bank-1", updatedAt: "2026-12-21T05:00:00.123Z" };
    const errors = (expectedVersions: unknown) => validateSync(plainToInstance(BankAccountsDto, { accounts: [], expectedVersions }));
    for (const valid of [undefined, [], [version]]) expect(errors(valid)).toEqual([]);
    for (const bad of [null, version, [{}], [{ ...version, updatedAt: "stale" }], Array(6).fill(version)]) {
      expect(errors(bad).map(error => error.property)).toContain("expectedVersions");
    }
  });

  it("locks before comparing all original bank rows, keeping concurrent changes and rejecting stale deletions", async () => {
    const { service, db, prisma } = setup();
    const editor = users.hrSensitive as never;
    const base = { bankName: "Vietcombank", accountName: "QA" };
    const first = await service.replaceBankAccounts(editor, "staff", {
      expectedVersions: [], accounts: [{ ...base, accountNumber: "0123456789" }]
    });
    expect(prisma.$queryRaw.mock.calls[0][0].join("")).toContain("FOR UPDATE");
    const [{ id, updatedAt }] = first;
    expect(updatedAt).toEqual(expect.any(String));
    const expectedVersions = [{ id, updatedAt: updatedAt! }];
    const masked = await service.bankAccounts(users.hr as never, "staff");
    expect(masked[0]).not.toHaveProperty("updatedAt");
    expect(masked[0].accountNumber.value).toBeNull();
    await expect(service.replaceBankAccounts(users.hr as never, "staff", { expectedVersions, accounts: [] }))
      .rejects.toBeInstanceOf(ForbiddenException);
    const updated = await service.replaceBankAccounts(editor, "staff", {
      expectedVersions, accounts: [{ id, ...base, bankBranch: "HCM" }]
    });
    expect(updated[0].updatedAt).not.toEqual(updatedAt);
    for (const stale of [[], expectedVersions, [expectedVersions[0], expectedVersions[0]]]) {
      await expect(service.replaceBankAccounts(editor, "staff", { expectedVersions: stale, accounts: [] }))
        .rejects.toThrow("tải lại hồ sơ");
    }
    expect(db.employeeBankAccount).toHaveLength(1);
    expect(db.employeeBankAccount[0].bankBranch).toBe("HCM");
    expect(db.auditLog.filter(row => row.action === "employee_bank.replace")).toHaveLength(2);
    expect(JSON.stringify(db.auditLog)).not.toMatch(/0123456789|pii:/);
    await service.replaceBankAccounts(editor, "staff", { expectedVersions: [{ id, updatedAt: updated[0].updatedAt! }], accounts: [] });
    expect(db.employeeBankAccount).toHaveLength(0);
  });

  it("replaces bank accounts, keeps a number not sent again, and keeps exactly one primary", async () => {
    const { service, db } = setup();
    const first = await service.replaceBankAccounts(users.hrSensitive as never, "staff", { accounts: [{ bankName: "Vietcombank", accountName: "LE MINH KHANG", accountNumber: "0123456789" }] });
    expect(first[0]).toMatchObject({ isPrimary: true, accountNumber: { value: "0123456789", masked: "•••• 6789" } });
    const second = await service.replaceBankAccounts(users.hrSensitive as never, "staff", {
      accounts: [
        { id: first[0].id, bankName: "Vietcombank", bankBranch: "HCM", accountName: "LE MINH KHANG" },
        { bankName: "Techcombank", accountName: "LE MINH KHANG", accountNumber: "1903 5555 4444", isPrimary: true }
      ]
    });
    expect(second.map((item) => [item.bankName, item.isPrimary, item.accountNumber.value])).toEqual(
      expect.arrayContaining([
        ["Vietcombank", false, "0123456789"],
        ["Techcombank", true, "190355554444"]
      ])
    );
    expect(JSON.stringify(db.employeeBankAccount)).not.toContain("0123456789");
    await expect(service.replaceBankAccounts(users.hrSensitive as never, "staff", { accounts: [{ bankName: "ACB", accountName: "X" }] })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("needs a start date for a dependent and an end not before the start", async () => {
    const { service } = setup();
    await expect(service.addRelative(users.hrSensitive as never, "staff", { fullName: "Lê Minh An", relation: "child", isDependent: true })).rejects.toThrow("ngày bắt đầu giảm trừ");
    const { id } = await service.addRelative(users.hrSensitive as never, "staff", { fullName: "Lê Minh An", relation: "child", isDependent: true, dependentFrom: "2026-01-01", identityNumber: "079226001234" });
    await expect(service.updateRelative(users.hrSensitive as never, "staff", id, { dependentTo: "2025-12-31" })).rejects.toThrow("Ngày kết thúc");
    const relatives = await service.relatives(users.hr as never, "staff");
    expect(relatives[0]).toMatchObject({ fullName: "Lê Minh An", isDependent: true, identityNumber: { value: null, masked: "•••• 1234" } });
  });

  it("does not touch another person's record through someone's id", async () => {
    const { service } = setup();
    const { id } = await service.addExperience(users.hr as never, "staff", { company: "ABC", fromDate: "2020-01-01", toDate: "2022-01-01" });
    await expect(service.deleteExperience(users.hr as never, "other", id)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.addExperience(users.hr as never, "staff", { company: "XYZ", fromDate: "2023-01-01", toDate: "2022-01-01" })).rejects.toThrow("Ngày kết thúc");
  });
});
