import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import type { AuditService } from "../../common/audit/audit.service";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { CreateContractDto, RenewContractDto } from "./contracts.dto";
import { ContractsService } from "./contracts.service";

const user = { account: { id: "manager", employeeId: "hr", adminRole: "system_admin" } } as AuthenticatedUser;
const employee = { id: "e", departmentId: "qa", positionId: "job", jobTitleId: null, profileData: { salaryForm: "grade" } };
const grade = {
  id: "g", name: "QA", code: "QA_HR04", editable: false, kind: "coefficient", baseAmount: "2000000",
  levels: [{ level: 2, months: 12, amount: "3700000", coefficient: 1.85, min: null, max: null }]
};
const startDate = "2026-12-01";
const line = { componentId: "gross", gradeId: "g", gradeLevel: 2, amount: 3700000 };
const terms = { employeeId: "e", contractTypeId: "type", startDate, code: "QA-26" };
const draft = { ...terms, salaryProfiles: [{ effectiveFrom: startDate, lines: [line] }] };

function setup() {
  const previous = { id: "previous", status: "active", employeeId: "e", employee, startDate: new Date("2026-01-01"), endDate: null };
  const db = {
    employee: { findUnique: jest.fn().mockResolvedValue(employee), findUniqueOrThrow: jest.fn().mockResolvedValue(employee) },
    salaryGrade: { findMany: jest.fn().mockResolvedValue([grade]), findFirst: jest.fn().mockResolvedValue(grade) },
    salaryComponent: { findMany: jest.fn().mockResolvedValue([{ id: "gross", code: "basic" }]) },
    salaryProfileLine: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    contractType: { findFirst: jest.fn().mockResolvedValue({ id: "type", code: "qa", status: "active", name: "QA" }) },
    contract: {
      findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(previous),
      findUniqueOrThrow: jest.fn().mockResolvedValue(previous), update: jest.fn(),
      create: jest.fn().mockImplementation(({ data }) => ({ id: "contract", ...data }))
    },
    auditLog: { create: jest.fn() }, employeeWorkHistory: { create: jest.fn() },
    department: { findUnique: jest.fn() }, jobPosition: { findUnique: jest.fn() },
    $queryRaw: jest.fn(), $transaction: jest.fn()
  };
  db.$transaction.mockImplementation(action => action(db));
  const scope = { resolve: jest.fn().mockResolvedValue({ level: "company" }), grantsFor: jest.fn().mockResolvedValue([{}]) };
  const salary = {
    access: jest.fn().mockResolvedValue({ canManage: true }), contractSnapshot: jest.fn().mockResolvedValue({ basicSalary: "protected" }),
    insert: jest.fn().mockResolvedValue({ id: "period" }), salaryAt: jest.fn().mockResolvedValue(null)
  };
  const service = new ContractsService(
    db as unknown as PrismaService, scope as unknown as DataScopeService,
    { contextFields: () => ({}) } as unknown as AuditService, { decryptAmount: Number } as unknown as PiiCipherService,
    salary as unknown as SalaryProfilesService
  );
  return { service, db, scope, salary };
}

describe("CT-03 / CT-05 salary grade contracts", () => {
  it.each([CreateContractDto, RenewContractDto])("rejects duplicate or impossible salary start dates in %p", async Dto => {
    const check = (...days: string[]) => validate(plainToInstance(Dto, {
      ...terms, salaryProfiles: days.map((effectiveFrom, i) => ({
        effectiveFrom, lines: [{ ...line, gradeLevel: i + 1, amount: i ? 3700000 : 2000000 }]
      }))
    }));
    const errors = await check(startDate, "2026-12-09", startDate);
    expect(errors.find(error => error.property === "salaryProfiles")?.constraints?.arrayUnique)
      .toBe("Các nhóm lương không được trùng ngày áp dụng.");
    expect(await check("2026-02-29", "2026-03-01")).not.toHaveLength(0);
    expect(await check("2028-03-01", "2028-02-29")).toHaveLength(0);
  });

  it("only accepts an id and level together, never client-supplied labels or other grade fields", async () => {
    const check = (item: object) => validate(plainToInstance(CreateContractDto, {
      ...terms, salaryProfiles: [{ effectiveFrom: startDate, lines: [item] }]
    }), { whitelist: true, forbidNonWhitelisted: true });
    expect(await check(line)).toHaveLength(0);
    expect(await check({ componentId: "gross", amount: 0 })).toHaveLength(0);
    expect(await check({ ...line, gradeId: undefined })).not.toHaveLength(0);
    expect(await check({ ...line, gradeLevel: undefined })).not.toHaveLength(0);
    expect(await check({ ...line, gradeLevel: 0 })).not.toHaveLength(0);
    expect(await check({ ...line, gradeName: "forged" })).not.toHaveLength(0);
    expect(await validate(plainToInstance(RenewContractDto, draft))).toHaveLength(0);
  });

  it("loads and audits only active scales of the employee's active position", async () => {
    const { db, service } = setup();
    const result = await service.salaryGrades(user, "e");
    expect(result.catalog).toMatchObject({ componentId: "gross", items: [{ code: grade.code, levels: [{ amount: 3700000, coefficient: 1.85 }] }] });
    expect(db.salaryGrade.findMany.mock.calls[0][0].where).toEqual({
      status: "active", positions: { some: { positionId: "job", position: { status: "active" } } }
    });
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "salary_grade.view", entityId: "e", afterValue: { positionId: "job" } });
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toContain("3700000");
  });

  it("requires both scopes before reading a scale", async () => {
    const { db, service, salary, scope } = setup();
    scope.resolve.mockResolvedValueOnce({ level: "department", departmentIds: [], employeeIds: [] });
    await expect(service.salaryGrades(user, "e")).rejects.toMatchObject({ status: 403 });
    salary.access.mockResolvedValue({ isSelf: true, canView: true, canManage: false });
    await expect(service.salaryGrades(user, "e")).rejects.toMatchObject({ status: 403 });
    expect(db.salaryGrade.findMany).not.toHaveBeenCalled();
    await expect(service.create(user, draft)).rejects.toMatchObject({ status: 403 });
    await expect(service.renew(user, "previous", draft)).rejects.toMatchObject({ status: 403 });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("honours an existing employee grant for the picker, creation and renewal without a department-wide grant", async () => {
    const { db, service, scope, salary } = setup();
    const manager = { ...user, account: { ...user.account!, adminRole: "user" as const } };
    scope.resolve.mockResolvedValue({ level: "self", departmentIds: [], employeeIds: ["hr", employee.id] });
    const permissions = new SalaryProfilesService(
      db as unknown as PrismaService, {} as PiiCipherService, scope as unknown as DataScopeService, {} as AuditService
    );
    salary.access.mockImplementation(permissions.access.bind(permissions));
    expect(await permissions.canManageDepartment(manager, employee.departmentId)).toBe(false);
    await expect(service.salaryGrades(manager, employee.id)).resolves.toMatchObject({ positionId: "job" });
    await service.create(manager, draft);
    await service.renew(manager, "previous", draft);
    expect(salary.access.mock.calls).toEqual([[manager, "e"], [manager, "e"], [manager, "e"]]);
  });

  it("keeps the contract scope mandatory even with salary permission", async () => {
    const { service, scope, salary, db } = setup();
    scope.resolve.mockResolvedValue({ level: "department", departmentIds: ["elsewhere"], employeeIds: [] });
    await expect(service.salaryGrades(user, employee.id)).rejects.toMatchObject({ status: 403 });
    await expect(service.create(user, draft)).rejects.toMatchObject({ status: 403 });
    await expect(service.renew(user, "previous", draft)).rejects.toMatchObject({ status: 404 });
    expect(salary.access).not.toHaveBeenCalled();
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("fails closed for inconsistent department data and skips salary checks on contracts with no new pay", async () => {
    const { service, db, salary } = setup();
    const incomplete = { ...employee, departmentId: null };
    db.employee.findUnique.mockResolvedValue(incomplete);
    db.contract.findUnique.mockResolvedValue({ id: "previous", employeeId: employee.id, employee: incomplete });
    await expect(service.salaryGrades(user, employee.id)).rejects.toMatchObject({ status: 403 });
    await expect(service.create(user, draft)).rejects.toMatchObject({ status: 403 });
    await expect(service.renew(user, "previous", draft)).rejects.toMatchObject({ status: 403 });
    expect(db.$transaction).not.toHaveBeenCalled();
    db.employee.findUnique.mockResolvedValue(employee);
    await service.create(user, terms);
    expect(salary.access).not.toHaveBeenCalled();
  });

  it("avoids grade disclosure for ordinary pay or absent positions", async () => {
    const { db, service } = setup();
    db.employee.findUnique.mockResolvedValueOnce({ ...employee, profileData: null })
      .mockResolvedValueOnce({ ...employee, positionId: null });
    expect((await service.salaryGrades(user, "e")).catalog).toBeNull();
    expect((await service.salaryGrades(user, "e")).catalog).toEqual({ items: [], componentId: null });
    expect(db.salaryGrade.findMany).not.toHaveBeenCalled();
  });

  it.each(["create", "renew"])("writes the server grade snapshot only on the matching salary line for %s", async mode => {
    const { db, service, salary } = setup();
    if (mode === "create") await service.create(user, draft);
    else await service.renew(user, "previous", draft);
    expect(salary.insert.mock.calls[0][2]).toMatchObject({ sourceType: "contract", sourceId: "contract", lines: [line] });
    expect(db.salaryProfileLine.updateMany).toHaveBeenCalledWith({
      where: { salaryProfileId: "period", componentId: "gross" },
      data: { gradeId: "g", gradeLevel: 2, gradeName: "QA", gradeCode: "QA_HR04", gradePositionId: "job" }
    });
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toContain("protected");
  });

  it("rejects repricing a locked step, changing position, archived scales and transfers since authorization", async () => {
    const { db, service, salary } = setup();
    await expect(service.create(user, { ...terms, salaryProfiles: [{ effectiveFrom: startDate, lines: [{ ...line, amount: 1 }] }] }))
      .rejects.toMatchObject({ status: 409 });
    await expect(service.create(user, { ...draft, positionId: "other" })).rejects.toMatchObject({ status: 409 });
    db.salaryGrade.findFirst.mockResolvedValueOnce(null);
    await expect(service.create(user, draft)).rejects.toMatchObject({ status: 409 });
    db.employee.findUniqueOrThrow.mockResolvedValueOnce({ ...employee, departmentId: "other" });
    await expect(service.create(user, draft)).rejects.toMatchObject({ status: 409 });
    expect(salary.insert).not.toHaveBeenCalled();
  });

  it("refuses missing grade, an editable range overflow and missing salary-line persistence", async () => {
    const { db, service } = setup();
    await expect(service.create(user, { ...terms, salaryProfiles: [{ effectiveFrom: startDate, lines: [{ componentId: "gross", amount: 10 }] }] }))
      .rejects.toMatchObject({ status: 400 });
    db.salaryGrade.findFirst.mockResolvedValueOnce({
      ...grade, editable: true, kind: "range", levels: [{ level: 2, months: 12, min: "1", max: "100000", amount: null }]
    });
    await expect(service.create(user, draft)).rejects.toMatchObject({ status: 400 });
    db.salaryProfileLine.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.create(user, draft)).rejects.toMatchObject({ status: 409 });
  });

  it("keeps the no-salary snapshot and ordinary salary writes independent of the catalogue", async () => {
    const { db, service, salary } = setup();
    await service.create(user, terms);
    expect(salary.salaryAt).toHaveBeenCalledWith("e", startDate);
    db.employee.findUniqueOrThrow.mockResolvedValueOnce({ ...employee, profileData: { salaryForm: "fixed" } });
    await service.create(user, { ...terms, salaryProfiles: [{ effectiveFrom: startDate, lines: [{ componentId: "gross", amount: 10 }] }] });
    expect(salary.insert).toHaveBeenCalledTimes(1);
    expect(db.salaryGrade.findFirst).not.toHaveBeenCalled();
    expect(db.salaryProfileLine.updateMany).not.toHaveBeenCalled();
  });
});
