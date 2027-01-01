import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { PATH_METADATA } from "@nestjs/common/constants";
import { Reflector } from "@nestjs/core";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { PermissionGuard } from "../auth/permission.guard";
import { EmployeesController } from "./employees.controller";
import { EmployeesService } from "./employees.service";

const manage = "employees.department.manage";
const accounts = "system.accounts.manage";
const actor = { account: { id: "editor", adminRole: "user", effectivePermissionKeys: [manage, accounts] } } as never;
const hrScope = { level: "department", employeeIds: [], departmentIds: ["hr"] };

function setup() {
  const row = {
    id: "qa", fullName: "QA", code: "QA", status: "active", startDate: new Date("2024-01-01"),
    department: { name: "HR" }, departmentId: "hr", manager: { id: "mgr", fullName: "Quản lý", profileData: { phone: "private" } },
    userAccount: { id: "account", displayName: "QA", permissionGroupId: "private" },
    documents: [{ id: "doc", fileName: "QA.pdf" }], contracts: [{ id: "contract", type: "fixed" }],
    taxCodeIndex: "private", taxCodeLast4: "1111",
    profileData: {
      laborType: "parttime", email: "qa@example.invalid", gender: "female", note: "QA",
      taxCode: "private", bankAccountName: "private", compensationAmount: "private", unknown: "private"
    }
  };
  const findUnique = jest.fn().mockResolvedValue(row);
  const scope = { resolve: jest.fn().mockResolvedValue(hrScope), assertEmployeeInScope: jest.fn() };
  const empty = {} as never;
  const service = new EmployeesService({ employee: { findUnique } } as never, empty, empty, empty, scope as never, empty, empty, empty, empty);
  const controller = new EmployeesController(service, scope as never, empty, empty, empty, empty);
  return { controller, scope, findUnique };
}

describe("HR-04 GET /employees/:id/edit", () => {
  it("denies account-only managers and requires the same HR permission as PATCH", async () => {
    const handler = EmployeesController.prototype.findForEdit;
    expect(Reflect.getMetadata(PATH_METADATA, handler)).toBe(":id/edit");
    const permissions = [accounts];
    const guard = new PermissionGuard(new Reflector(), {
      userAccount: { findUnique: async () => ({ accountStatus: "active", adminRole: "user", permissionGroup: { permissions } }) },
      permissionDefinition: { findMany: async () => [{ key: manage }, { key: accounts }] }
    } as never);
    const context = new ExecutionContextHost([{ user: actor }], EmployeesController, handler);
    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    permissions.push(manage);
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it("loads the full editable projection in HR scope, without exposing account, manager or private records", async () => {
    const { controller, scope } = setup();
    const employee = await controller.findForEdit("qa", actor);
    expect(scope.resolve).toHaveBeenCalledWith(actor, [manage]);
    expect(scope.assertEmployeeInScope).toHaveBeenCalledWith(hrScope, "qa");
    expect(employee).toMatchObject({
      id: "qa", employeeType: "parttime", managerName: "Quản lý", accountId: "account",
      documents: [{ id: "doc" }], contracts: [{ id: "contract" }],
      profileData: { email: "qa@example.invalid", gender: "female", note: "QA" }
    });
    expect(employee).not.toHaveProperty("taxCodeLast4");
    expect(employee).not.toHaveProperty("userAccount");
    expect(employee).not.toHaveProperty("manager");
    expect(JSON.stringify(employee)).not.toContain("private");
  });

  it("rejects out-of-scope IDs before loading the employee, even with broader account permissions", async () => {
    const { controller, scope, findUnique } = setup();
    scope.assertEmployeeInScope.mockRejectedValue(new NotFoundException());
    await expect(controller.findForEdit("other", actor)).rejects.toThrow(NotFoundException);
    expect(scope.resolve).toHaveBeenCalledWith(actor, [manage]);
    expect(findUnique).not.toHaveBeenCalled();
  });
});
