import { BadRequestException } from "@nestjs/common";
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
