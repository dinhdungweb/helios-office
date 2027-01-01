import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { definitionKey, employeeCustomValueKey } from "../employee-fields/employee-field-keys";
import { EmployeeFieldsService } from "../employee-fields/employee-fields.service";
import { EmployeesController } from "./employees.controller";
import { UpdateEmployeeDto } from "./employees.dto";
import { EmployeesService } from "./employees.service";

const managers = "11111111-1111-4111-8111-111111111111";
const health = "22222222-2222-4222-8222-222222222222";
const hours = "33333333-3333-4333-8333-333333333333";
const result = "44444444-4444-4444-8444-444444444444";
const examiner = "55555555-5555-4555-8555-555555555555";
const values = [
  { fieldId: managers, fieldVersion: 3, version: 1, value: ["qa-manager"] },
  { fieldId: health, fieldVersion: 3, version: 1, value: [{ [result]: "QA row", [examiner]: "qa-examiner" }] },
  { fieldId: hours, fieldVersion: 3, version: 1, value: "48" }
];
const actor = { account: { id: "editor", employeeId: "hr", adminRole: "user" } } as never;

function setup() {
  const pii = new PiiCipherService(new ConfigService({ PII_ENCRYPTION_KEY: "test cipher", PII_INDEX_KEY: "test index" }));
  const catalog = [
    { id: managers, name: "Quản lý", type: "users" },
    { id: health, name: "Sức khỏe", type: "tableplus", children: [
      { id: result, name: "Kết quả", type: "char" }, { id: examiner, name: "Người khám", type: "user" }
    ] },
    { id: hours, name: "Giờ làm", type: "radio", options: [{ label: "48 giờ", value: "48" }] }
  ].map(({ id, ...field }) => ({
    id, active: true, version: 3, createdAt: new Date(), updatedAt: new Date(),
    definition: pii.encrypt(JSON.stringify(field), definitionKey)
  }));
  const before = {
    id: "employee", title: "Manual title", positionId: "pos", jobTitleId: null,
    fullName: "QA", departmentId: "dept", department: { name: "QA" },
    status: "active", startDate: new Date("2023-01-01"), contracts: []
  };
  const access = jest.fn().mockResolvedValue({ canManageSensitive: true });
  const scope = {
    resolve: jest.fn().mockResolvedValue({ level: "company" }), grantsFor: jest.fn().mockResolvedValue([{}]),
    assertEmployeeInScope: jest.fn(), departmentInScope: jest.fn().mockReturnValue(true), employeeWhere: jest.fn()
  };
  const tx = {
    $queryRaw: jest.fn().mockResolvedValue([{ departmentId: "dept" }]),
    employee: { update: jest.fn().mockResolvedValue({ ...before, fullName: "QA edited" }) },
    employeeField: { findMany: jest.fn().mockResolvedValue(catalog) },
    employeeCustomFieldValue: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    auditLog: { create: jest.fn() }
  };
  const commit = jest.fn();
  const prisma = {
    employee: { findUnique: jest.fn().mockResolvedValue(before) },
    jobPosition: { findUnique: jest.fn().mockResolvedValue({ id: "pos", name: "Generated title", status: "active" }) },
    department: { findUnique: jest.fn().mockResolvedValue({ status: "active" }) },
    userAccount: { count: jest.fn().mockResolvedValue(2) },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(async (callback: (db: typeof tx) => Promise<unknown>) => {
      const response = await callback(tx);
      commit();
      return response;
    })
  };
  const audit = { contextFields: () => ({}) } as never;
  const fields = new EmployeeFieldsService(prisma as never, scope as never, { access } as never, pii, audit);
  const empty = {} as never;
  const service = new EmployeesService(prisma as never, empty, empty, empty, scope as never, audit, empty, empty, empty, fields);
  const controller = new EmployeesController(service, scope as never, empty, empty, empty, empty);
  const patch = (dto: UpdateEmployeeDto) => controller.update(before.id, dto, actor);
  return { patch, pii, tx, access, scope, prisma, fields, commit };
}

it("validates the optional PATCH envelope with nested IDs and versions", () => {
  const validate = (customFields: unknown) => validateSync(plainToInstance(UpdateEmployeeDto, { customFields }));
  expect(validate(undefined)).toEqual([]);
  expect(validate({ values })).toEqual([]);
  for (const invalid of [null, [], {}, { values: [{ ...values[0], version: -1 }] }, { values: [{ ...values[1], fieldId: "bad" }] }]) {
    expect(validate(invalid).map(error => error.property)).toContain("customFields");
  }
});

it("saves all three types with the general profile in one transaction and audits only field IDs", async () => {
  const { patch, tx, pii, prisma, commit } = setup();
  const response = await patch({ fullName: "QA edited", positionId: "pos", customFields: { values } });
  expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  expect(commit).toHaveBeenCalledTimes(1);
  expect(response).toMatchObject({ fullName: "QA edited", title: "Manual title" });
  expect(prisma.jobPosition.findUnique).not.toHaveBeenCalled();
  expect(tx.employee.update.mock.calls[0][0].data.title).toBeUndefined();
  expect(prisma.userAccount.count.mock.calls[0][0].where.id.in).toEqual(["qa-manager", "qa-examiner"]);
  expect(tx.employeeCustomFieldValue.updateMany).toHaveBeenCalledTimes(3);
  for (const [index, { fieldId, value }] of values.entries()) {
    const { where, data } = tx.employeeCustomFieldValue.updateMany.mock.calls[index][0];
    expect(where).toEqual({ employeeId: "employee", fieldId, version: 1 });
    expect(data.version).toEqual({ increment: 1 });
    expect(JSON.parse(pii.decrypt(data.value, employeeCustomValueKey("employee", fieldId)))).toEqual(value);
  }
  expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({
    actorId: "hr", action: "employee_custom_fields.update", afterValue: { fieldIds: [managers, health, hours] }
  });
  expect(tx.auditLog.create.mock.calls[1][0].data).toMatchObject({ actorId: "hr", action: "employee.update", entityId: "employee" });
  expect(prisma.auditLog.create).not.toHaveBeenCalled();
  expect(JSON.stringify([response, tx.auditLog.create.mock.calls, prisma.auditLog.create.mock.calls])).not.toMatch(/QA row|qa-manager|qa-examiner/);
});

it("keeps all original employee columns when only custom fields changed", async () => {
  const { patch, tx, prisma, commit } = setup();
  await patch(plainToInstance(UpdateEmployeeDto, { customFields: { values } }));
  expect(commit).toHaveBeenCalledTimes(1);
  expect(tx.employee.update).not.toHaveBeenCalled();
  expect(prisma.auditLog.create).not.toHaveBeenCalled();
  expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
});

it("leaves ordinary HR-04 edits independent of the sensitive fields API", async () => {
  const { patch, tx, prisma, access } = setup();
  await patch({ fullName: "QA edited" });
  expect(access).not.toHaveBeenCalled();
  expect(tx.employeeField.findMany).not.toHaveBeenCalled();
  expect(tx.employee.update).toHaveBeenCalledTimes(1);
  expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
});

it("rejects unauthorized source or destination departments and a concurrent transfer", async () => {
  const { patch, access, scope, commit, tx } = setup();
  access.mockResolvedValueOnce({ canManageSensitive: false });
  await expect(patch({ customFields: { values } })).rejects.toThrow(ForbiddenException);
  scope.resolve.mockResolvedValue({ level: "department", departmentIds: ["dept"], employeeIds: [] });
  await expect(patch({ departmentId: "other", customFields: { values } })).rejects.toThrow(ForbiddenException);
  tx.$queryRaw.mockResolvedValueOnce([{ departmentId: "moved" }]);
  await expect(patch({ customFields: { values } })).rejects.toThrow(ConflictException);
  expect(tx.employeeField.findMany).not.toHaveBeenCalled();
  expect(commit).not.toHaveBeenCalled();
});

it("blocks stale metadata, unauthorized nested references and stale values before changing the profile", async () => {
  const { patch, tx, prisma, commit } = setup();
  const dto = { fullName: "QA edited", customFields: { values } };
  const stale = values.map(item => ({ ...item, fieldVersion: 1 }));
  await expect(patch({ ...dto, customFields: { values: stale } })).rejects.toThrow(ConflictException);
  prisma.userAccount.count.mockResolvedValueOnce(1);
  await expect(patch(dto)).rejects.toThrow(BadRequestException);
  tx.employeeCustomFieldValue.updateMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });
  await expect(patch(dto)).rejects.toThrow(ConflictException);
  expect(tx.employee.update).not.toHaveBeenCalled();
  expect(commit).not.toHaveBeenCalled();
});

it("aborts the transaction containing encrypted values and their audit if the employee write fails", async () => {
  const { patch, tx, prisma, commit } = setup();
  tx.employee.update.mockRejectedValueOnce(new Error("profile write failed"));
  await expect(patch({ fullName: "QA edited", customFields: { values } })).rejects.toThrow("profile write failed");
  expect(tx.employeeCustomFieldValue.updateMany).toHaveBeenCalledTimes(3);
  expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  expect(commit).not.toHaveBeenCalled();
  expect(prisma.auditLog.create).not.toHaveBeenCalled();
});

it("rolls back both writes if the second audit fails", async () => {
  const { patch, tx, commit } = setup();
  tx.auditLog.create.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("audit failed"));
  await expect(patch({ fullName: "QA edited", customFields: { values } })).rejects.toThrow("audit failed");
  expect(tx.employee.update).toHaveBeenCalledTimes(1);
  expect(commit).not.toHaveBeenCalled();
});

it("keeps the standalone PUT on its own transaction with the same sensitive permission check", async () => {
  const { fields, access, prisma } = setup();
  access.mockResolvedValueOnce({ canManageSensitive: false });
  await expect(fields.saveValues(actor, "employee", { values })).rejects.toThrow(ForbiddenException);
  await expect(fields.saveValues(actor, "employee", { values })).resolves.toEqual({ employeeId: "employee", updated: 3 });
  expect(prisma.$transaction).toHaveBeenCalledTimes(1);
});
