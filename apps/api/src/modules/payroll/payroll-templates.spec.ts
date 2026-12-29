import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Workbook } from "exceljs";
import { PayrollTemplatesService } from "./payroll-templates.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PayrollTemplateDefaultsDto } from "./payroll-template-configuration";

jest.mock("./payroll-settings", () => ({ identifyPayrollTemplate: jest.fn().mockResolvedValue("QA_PY06"), readPayrollSettings: jest.fn() }));

const user: AuthenticatedUser = { sub: "admin", roles: [], claims: {}, account: null };
const columns = [{ key: "THUC_LINH", label: "Thực lĩnh", source: "constant" as const, value: "1", aggregate: "sum" as const, showOnPayslip: true }];
const defaults: PayrollTemplateDefaultsDto = { keyword: "QA", source: "attendance", departmentIds: ["dept"], positionIds: ["position"],
  managerIds: ["manager"], followerIds: ["follower"], showPayslip: false, description: "QA", payrollMethod: "day_work" };

function setup() {
  const current = { number: 1, name: "QA", columns, configuration: defaults };
  const tx = {
    payrollTemplate: { findUnique: jest.fn().mockResolvedValue({ id: "template", currentVersion: 1, archivedAt: null }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: "template", currentVersion: 2 }),
      create: jest.fn().mockResolvedValue({ id: "template", currentVersion: 1 }), updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    payrollTemplateVersion: { findUniqueOrThrow: jest.fn().mockResolvedValue(current), create: jest.fn() },
    department: { count: jest.fn().mockResolvedValue(1) }, jobPosition: { count: jest.fn().mockResolvedValue(1) },
    employee: { count: jest.fn().mockResolvedValue(2) }, auditLog: { create: jest.fn() }
  };
  const prisma = { $transaction: jest.fn(async work => work(tx)) };
  const scopes = { resolve: jest.fn().mockResolvedValue({ level: "department", departmentIds: ["dept"], employeeIds: [] }),
    employeeWhere: jest.fn().mockReturnValue({ departmentId: { in: ["dept"] } }) };
  const service = new PayrollTemplatesService(prisma as never, { contextFields: () => ({}) } as never, scopes as never);
  return { service, tx, current };
}

it("stores the Admin's defaults with the same immutable version as the columns", async () => {
  const { service, tx } = setup();
  await service.create(user, { name: " QA ", columns, configuration: defaults });
  const version = tx.payrollTemplate.create.mock.calls[0][0].data.versions.create;
  expect(version).toMatchObject({ number: 1, name: "QA", columns, configuration: defaults });
  expect(tx.auditLog.create.mock.calls[0][0].data.afterValue).toEqual({ version: 1, archived: false });
});

it("edits an inactive template and leaves its status alone", async () => {
  const { service, tx } = setup();
  const archivedAt = new Date();
  tx.payrollTemplate.findUnique.mockResolvedValue({ id: "template", currentVersion: 1, archivedAt });
  await service.update(user, "template", { expectedVersion: 1, name: "QA 2", columns, configuration: defaults });
  expect(tx.payrollTemplate.updateMany).toHaveBeenCalledWith({
    where: { id: "template", currentVersion: 1, archivedAt, deletedAt: null }, data: { name: "QA 2", currentVersion: 2 }
  });
  expect(tx.auditLog.create.mock.calls.map(([{ data }]) => [data.action, data.afterValue])).toEqual([["payroll_template.update", { version: 2, archived: true }]]);
});

it("changes only the status from the edit form without adding a version", async () => {
  const { service, tx } = setup();
  await service.update(user, "template", { expectedVersion: 1, name: "QA", columns, configuration: defaults, active: false });
  expect(tx.payrollTemplateVersion.create).not.toHaveBeenCalled();
  expect(tx.payrollTemplate.updateMany.mock.calls[0][0].data).toEqual({ name: "QA", currentVersion: 1, archivedAt: expect.any(Date) });
  expect(tx.auditLog.create.mock.calls.map(([{ data }]) => data.action)).toEqual(["payroll_template.archive"]);
});

it("creates a new version for a settings-only edit without rewriting the previous version", async () => {
  const { service, tx, current } = setup();
  await service.update(user, "template", { expectedVersion: 1, name: "QA", columns, configuration: { ...defaults, showPayslip: true } });
  expect(tx.payrollTemplateVersion.create).toHaveBeenCalledWith({ data: {
    templateId: "template", number: 2, name: "QA", columns, configuration: { ...defaults, showPayslip: true }
  } });
  expect(current.configuration.showPayslip).toBe(false);
});

it("preserves defaults when an older client changes only columns/name", async () => {
  const { service, tx } = setup();
  await service.update(user, "template", { expectedVersion: 1, name: "QA renamed", columns });
  expect(tx.payrollTemplateVersion.create.mock.calls[0][0].data.configuration).toEqual(defaults);
});

it("does not create another version when nothing changed", async () => {
  const { service, tx } = setup();
  await service.update(user, "template", { expectedVersion: 1, name: "QA", columns, configuration: defaults });
  expect(tx.payrollTemplateVersion.create).not.toHaveBeenCalled();
  expect(tx.auditLog.create).not.toHaveBeenCalled();
});

it("rejects a hidden/out-of-scope department before creating a template", async () => {
  const { service, tx } = setup(); tx.department.count.mockResolvedValue(0);
  await expect(service.create(user, { name: "QA", columns, configuration: defaults })).rejects.toBeInstanceOf(BadRequestException);
  expect(tx.payrollTemplate.create).not.toHaveBeenCalled();
  expect(tx.employee.count.mock.calls[0][0].where.AND[0]).toEqual({ departmentId: { in: ["dept"] } });
});

it("rejects a manager/follower outside the current payroll scope", async () => {
  const { service, tx } = setup(); tx.employee.count.mockResolvedValue(1);
  await expect(service.update(user, "template", { name: "QA", expectedVersion: 1, columns, configuration: defaults })).rejects.toBeInstanceOf(BadRequestException);
  expect(tx.payrollTemplateVersion.create).not.toHaveBeenCalled();
});

it("keeps advanced settings when an older client updates the base defaults", async () => {
  const { service, tx, current } = setup();
  const advanced = { autoCreate: { mode: "day", day: 9, month: "previous" }, linkSummary: false,
    viewerRules: [{ subjects: [{ type: "department", id: "dept" }], scope: "department" }] };
  current.configuration = { ...defaults, ...advanced } as PayrollTemplateDefaultsDto;
  await service.update(user, "template", { expectedVersion: 1, name: "QA", columns, configuration: { ...defaults, showPayslip: true } });
  expect(tx.payrollTemplateVersion.create.mock.calls[0][0].data.configuration).toEqual({ ...defaults, ...advanced, showPayslip: true });
  expect(current.configuration.showPayslip).toBe(false);
});

it("allows the Admin to explicitly remove scheduling and viewer rules", async () => {
  const { service, tx, current } = setup();
  current.configuration = { ...defaults, autoCreate: { mode: "day", day: 9, month: "previous" },
    viewerRules: [{ subjects: [{ type: "department", id: "dept" }], scope: "department" }] };
  await service.update(user, "template", { expectedVersion: 1, name: "QA", columns,
    configuration: { ...defaults, autoCreate: { mode: "none", month: "current" }, viewerRules: [] } });
  expect(tx.payrollTemplateVersion.create.mock.calls[0][0].data.configuration).toMatchObject({ autoCreate: { mode: "none", month: "current" }, viewerRules: [] });
});

it("lists imports and archiving in the history and keeps versions that were never logged", async () => {
  const at = (day: number) => new Date(Date.UTC(2026, 11, day));
  const auditLog = { findMany: jest.fn().mockResolvedValue([
    { id: "c", action: "payroll_template.archive", createdAt: at(4), afterValue: { version: 2, archived: true }, actorAccount: { displayName: "Admin" }, employee: null },
    { id: "b", action: "payroll_template.dataset.import", createdAt: at(3), afterValue: { keyword: "DATA_QA", rows: 2 }, actorAccount: null, employee: { fullName: "Kế toán" } },
    { id: "a", action: "payroll_template.update", createdAt: at(2), afterValue: { version: 2, archived: false }, actorAccount: null, employee: null }
  ]) };
  const none = { findMany: jest.fn().mockResolvedValue([]) };
  const prisma = { auditLog, department: none, jobPosition: none, employee: none,
    payrollTemplate: { findUnique: jest.fn().mockResolvedValue({ id: "template", currentVersion: 2, versions: [{ number: 2, createdAt: at(2) }, { number: 1, createdAt: at(1) }] }) },
    payrollTemplateVersion: { findUnique: jest.fn().mockResolvedValue({ number: 2, name: "QA", columns, configuration: null }) } };
  const service = new PayrollTemplatesService(prisma as never, {} as never, {} as never);
  const { activity } = await service.detail("template");
  expect(activity.map(({ type, actor, version }) => [type, actor, version])).toEqual([
    ["archive", "Admin", 2], ["dataset.import", "Kế toán", null], ["update", null, 2], ["create", null, 1]]);
  expect(activity[1]).toMatchObject({ keyword: "DATA_QA", rows: 2 });
  expect(auditLog.findMany.mock.calls[0][0].where).toMatchObject({ entityType: "PayrollTemplate", entityId: "template" });
});

it("exports only the requested payroll types and fields, and records the export", async () => {
  const none = { findMany: jest.fn().mockResolvedValue([]) };
  const row = { id: "one", code: "BL1", name: "QA", currentVersion: 1, archivedAt: new Date(), updatedAt: new Date(), versions: [{ configuration: null }] };
  const auditLog = { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() };
  const prisma = { auditLog, department: none, jobPosition: none, employee: none, payrollTemplate: { findMany: jest.fn().mockResolvedValue([row]) } };
  const service = new PayrollTemplatesService(prisma as never, { contextFields: () => ({}) } as never, {} as never);
  const { body } = await service.export(user, { templateIds: ["one"], fields: ["code", "status"] });
  const workbook = new Workbook();
  await workbook.xlsx.load(body as never);
  const values = workbook.worksheets[0].getSheetValues().flatMap(line => Array.isArray(line) ? [line.slice(1)] : []);
  expect(values).toEqual([["Mã loại bảng lương", "Trạng thái"], ["BL1", "Không hoạt động"]]);
  expect(auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "payroll_template.export", afterValue: { templateIds: ["one"], fields: ["code", "status"] } });
  await expect(service.export(user, { templateIds: ["one", "gone"] })).rejects.toBeInstanceOf(NotFoundException);
});
