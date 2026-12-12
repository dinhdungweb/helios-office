import { ConfigService } from "@nestjs/config";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { TransferContext, SheetRow } from "../../common/import-export/import-export.types";
import type { EmployeeFieldsService } from "../employee-fields/employee-fields.service";
import { EmployeeMappedImportHandler } from "./employee-mapped-import.handler";

describe("HR-35 mapped employee import", () => {
  const definition = { id: "c929d615-6f27-453d-9303-06b09ae19ca4", name: "QA text", type: "text", active: true, version: 1, multiple: false, required: false, children: [], options: [] };
  const stringField = { ...definition, id: "8ad8bfa0-5681-454d-88aa-f06e679ff8b4", name: "QA char", type: "char" };
  const key = `custom:${definition.id}`, charKey = `custom:${stringField.id}`;
  const existing = { id: "qa-person", code: "QA_A", fullName: "QA Import A", title: "Original free-text title", departmentId: "qa-dept", positionId: null, jobTitleId: null, managerId: null, startDate: new Date("2026-01-01"), attendanceCode: null, updatedAt: new Date("2026-12-12T00:00:00Z") };
  const db = {
    userAccount: { findUnique: jest.fn() }, employee: { findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn(), update: jest.fn(), create: jest.fn() },
    employeeField: { findMany: jest.fn() }, auditLog: { create: jest.fn() },
    department: { findMany: jest.fn().mockResolvedValue([{ id: "qa-dept", code: "QA", name: "QA department", status: "active" }]) }, jobPosition: { findMany: jest.fn().mockResolvedValue([]) }, jobTitle: { findMany: jest.fn().mockResolvedValue([]) },
    $queryRaw: jest.fn(), $transaction: jest.fn()
  };
  const fields = { list: jest.fn(), values: jest.fn(), prepareCreation: jest.fn(), applyImportedValues: jest.fn(), decode: jest.fn(value => value) };
  const pii = new PiiCipherService(new ConfigService({ NODE_ENV: "test" })); pii.onModuleInit();
  const scopes = new DataScopeService(db as unknown as PrismaService);
  const grant = jest.spyOn(scopes, "grantsFor");
  jest.spyOn(scopes, "resolve").mockResolvedValue({ level: "company" });
  const handler = new EmployeeMappedImportHandler(db as unknown as PrismaService, {} as ImportExportRegistry, scopes, fields as unknown as EmployeeFieldsService, pii);
  const context: TransferContext = { accountId: "qa-hr", employeeId: null, jobId: "qa-job", scope: { level: "company" }, options: { mode: "warning", sensitiveScope: { level: "company" }, fieldVersions: [{ id: definition.id, version: 1 }, { id: stringField.id, version: 1 }], mapping: [{ field: "code", column: "A" }, { field: "fullName", column: "B" }, { field: key, column: "G" }, { field: charKey, column: "H" }] } };
  const row = (extra: SheetRow["values"] = {}): SheetRow => ({ row: 2, values: { code: "QA_A", fullName: "QA Import A", department: "QA department", startDate: "01/01/2026", [key]: "QA private new", [charKey]: "QA-A", ...extra } });
  beforeEach(() => {
    jest.clearAllMocks();
    db.userAccount.findUnique.mockResolvedValue({ id: "qa-hr", adminRole: "user", accountStatus: "active", employee: null });
    grant.mockResolvedValue([{ key: "employees.department.manage", scope: "company", scopable: true, sources: [] }]);
    db.employee.findMany.mockResolvedValue([]); db.employee.count.mockResolvedValue(0); db.employee.findUnique.mockResolvedValue(existing);
    db.employee.update.mockResolvedValue(existing); db.jobPosition.findMany.mockResolvedValue([]);
    db.employeeField.findMany.mockResolvedValue([definition, stringField]);
    fields.list.mockResolvedValue({ items: [definition, stringField], canWriteValues: true });
    fields.values.mockResolvedValue({ values: [{ fieldId: definition.id, fieldVersion: 1, version: 1, value: "QA private old" }, { fieldId: stringField.id, fieldVersion: 1, version: 1, value: "QA-A" }] });
    db.$transaction.mockImplementation(callback => callback(db));
  });
  it("seals every staged value and exposes only mapped cells through the authorized preview", async () => {
    const [validated] = await handler.validate([row()], context);
    expect(validated.errors).toBeUndefined();
    expect(JSON.stringify(validated)).not.toContain("QA private");
    expect(validated.data!.sealed).toMatch(/^pii:v1:/);
    const [preview] = await handler.previewRows([{ row: 2, data: validated.data! }], context);
    expect(preview.data).toEqual({ code: "QA_A", fullName: "QA Import A", [key]: "QA private new", [charKey]: "QA-A", _action: "created", _changed: [], _before: {}, _summary: { rows: 0, fields: 0 }, _mode: "warning", _performer: undefined });
    expect(preview.data).not.toHaveProperty("department");
    expect(preview.data).not.toHaveProperty("sealed");
  });
  it("retains an existing value when its mapped Excel cell is blank, matching Trial 3986", async () => {
    db.employee.findMany.mockResolvedValue([existing]);
    const [validated] = await handler.validate([row({ [charKey]: null })], context);
    const [preview] = await handler.previewRows([{ row: 2, data: validated.data! }], context);
    expect(preview.data).toMatchObject({ [key]: "QA private new", [charKey]: "QA-A", _changed: [key], _before: { [key]: "QA private old" } });
  });
  it("reports the exact two old/new changes for warning mode, matching Trial 3987", async () => {
    db.employee.findMany.mockResolvedValue([existing]);
    const [validated] = await handler.validate([row({ [charKey]: "QA-WARNING" })], context);
    const [preview] = await handler.previewRows([{ row: 2, data: validated.data! }], context);
    expect(preview.data).toMatchObject({ _changed: [key, charKey], _before: { [key]: "QA private old", [charKey]: "QA-A" }, _action: "updated" });
  });
  it("accepts empty position and title on a new profile, matching Trial 3985", async () => {
    const [validated] = await handler.validate([row()], context);
    expect(validated.data).toBeDefined();
    expect(validated.errors).toBeUndefined();
  });
  it("rejects a copied ciphertext under a different Excel row or job", async () => {
    const [validated] = await handler.validate([row()], context);
    await expect(handler.previewRows([{ row: 3, data: validated.data! }], context)).rejects.toThrow();
    await expect(handler.previewRows([{ row: 2, data: validated.data! }], { ...context, jobId: "different-job" })).rejects.toThrow();
  });
  it("does not disclose a preview after sensitive view rights are revoked", async () => {
    const [validated] = await handler.validate([row()], context);
    fields.list.mockRejectedValueOnce(new ForbiddenException("revoked"));
    await expect(handler.previewRows([{ row: 2, data: validated.data! }], context)).rejects.toBeInstanceOf(ForbiddenException);
  });
  it("rejects a revoked management permission in the worker", async () => {
    grant.mockResolvedValue([]);
    await expect(handler.validate([row()], context)).rejects.toBeInstanceOf(ForbiddenException);
  });
  it("keeps the original scope even when the current scope broadens", async () => {
    const [result] = await handler.validate([row()], { ...context, scope: { level: "department", departmentIds: ["other"], employeeIds: [] } });
    expect(result.data).toBeUndefined();
    expect(result.errors![0].message).toContain("phạm vi import");
  });
  it("rejects a changed definition catalog before preparing a row", async () => {
    fields.list.mockResolvedValue({ items: [{ ...definition, version: 2 }, stringField], canWriteValues: true });
    await expect(handler.validate([row()], context)).rejects.toBeInstanceOf(ConflictException);
  });
  it("rejects duplicate employee codes within the file", async () => {
    const results = await handler.validate([row(), { ...row(), row: 3 }], context);
    expect(results[0].data).toBeDefined(); expect(results[1].errors![0].message).toContain("bị lặp");
  });
  it("does not overwrite a profile edited after the warning preview", async () => {
    db.employee.findMany.mockResolvedValue([existing]);
    const [validated] = await handler.validate([row()], context);
    db.employee.findUnique.mockResolvedValue({ ...existing, updatedAt: new Date("2026-12-12T01:00:00Z") });
    await expect(handler.commit([{ row: 2, data: validated.data! }], context)).rejects.toBeInstanceOf(ConflictException);
    expect(db.employee.update).not.toHaveBeenCalled(); expect(fields.applyImportedValues).not.toHaveBeenCalled();
  });
  it("includes changes beyond the twentieth row in the warning summary", async () => {
    db.employee.findMany.mockResolvedValue([existing]);
    const input = Array.from({ length: 20 }, (_, index) => ({ ...row({ code: `QA_NEW_${index}` }), row: index + 2 }));
    input.push({ ...row({ [charKey]: "QA changed last" }), row: 22 });
    const validated = await handler.validate(input, context);
    expect(validated.every(result => result.data)).toBe(true);
    const preview = await handler.previewRows(validated.map(result => ({ row: result.row, data: result.data! })), context);
    expect(preview[0].data).toMatchObject({ _changed: [], _summary: { rows: 1, fields: 2 } });
  });
  it("retains an unmapped free-text title on a custom-field-only update", async () => {
    db.employee.findMany.mockResolvedValue([existing]);
    const [validated] = await handler.validate([row()], context);
    await expect(handler.commit([{ row: 2, data: validated.data! }], context)).resolves.toEqual({ created: 0, updated: 1 });
    expect(db.employee.update.mock.calls[0][0].data.title).toBe("Original free-text title");
  });
  it("keeps a previously assigned inactive position but rejects a new inactive assignment", async () => {
    db.jobPosition.findMany.mockResolvedValue([{ id: "old-position", code: "OLD", name: "Old position", status: "archived" }]);
    db.employee.findMany.mockResolvedValue([{ ...existing, positionId: "old-position" }]);
    expect((await handler.validate([row()], context))[0].data).toBeDefined();
    db.employee.findMany.mockResolvedValue([]);
    expect((await handler.validate([row({ position: "OLD" })], context))[0].errors![0].message).toContain("Vị trí");
  });
});
