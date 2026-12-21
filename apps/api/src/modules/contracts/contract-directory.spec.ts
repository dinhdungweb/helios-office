import { BadRequestException, ForbiddenException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { countGroups, salaryCells, snapshotCells, validateEditorContent } from "./contract-directory";
import { ContractsService } from "./contracts.service";

const user = { account: { id: "a", employeeId: "staff", adminRole: "user" } } as AuthenticatedUser;
const admin = { account: { ...user.account, adminRole: "system_admin" } } as AuthenticatedUser;
const create = (grants: string[] = []) => {
  const db = {
    contractPolicy: { findUnique: async () => ({ allowSalaryView: false }) },
    contract: { findMany: jest.fn().mockResolvedValue([{ id: "c", employeeId: "target", appendices: [] }]) },
    employee: { findUnique: async () => ({ id: "target", departmentId: "d" }) },
    contractFormDraft: {
      findUnique: jest.fn().mockResolvedValue({ id: "private", employeeId: "target", salary: true, updatedAt: new Date() })
    },
    salaryProfile: { findMany: jest.fn().mockResolvedValue([]) },
    auditLog: { create: jest.fn() }
  };
  const scope = {
    grantsFor: async (_id: string, keys: string[]) => keys.filter((k) => grants.includes(k)),
    resolve: async (actor: AuthenticatedUser) =>
      actor === admin ? { level: "company" } : { level: "department", employeeIds: [], departmentIds: ["d"] },
    employeeWhere: (s: { level: string }) => (s.level === "company" ? {} : { departmentId: "d" })
  };
  const cipher = { decrypt: jest.fn(), decryptAmount: jest.fn((x: string) => Number(x)) };
  const service = new ContractsService(
    db as never,
    scope as never,
    { contextFields: () => ({}) } as never,
    cipher as never,
    { access: async () => ({ canManage: false }) } as never
  );
  return { service, db, cipher };
};
describe("CT-01 directory salary", () => {
  it("keeps business salary separate from gross, preserves zero and never double-counts insurance", () => {
    const cells = salaryCells([{ id: "sales", kind: "salary", code: "QA_BASIC", amount: 1234567 }], null);
    expect(cells).toMatchObject({ total: 1234567, "component:sales": 1234567 });
    expect(cells.position).toBeUndefined();
    const lines = [
      { id: "base", kind: "salary", code: "basic", amount: 0 },
      { id: "meal", kind: "allowance", amount: 50 }
    ];
    expect(salaryCells(lines, 200)).toMatchObject({ total: 50, insurance: 200, position: 0, allowance: 50 });
    expect(snapshotCells({ basicSalary: null, insuranceSalary: null, allowances: [] })).toEqual({});
  });
  it("never queries amounts without contract scope", async () => {
    const { service, db } = create(["permission.salary.view"]);
    expect(await service.directorySalaries(user, ["c"])).toEqual({});
    expect(db.contract.findMany).not.toHaveBeenCalled();
  });
  it("limits a viewer with no salary grants to their own contracts within scope", async () => {
    const { service, db } = create(["permission.hrm-contracts.view"]);
    db.contract.findMany.mockResolvedValue([]);
    await service.directorySalaries(user, ["c"]);
    expect(db.contract.findMany.mock.calls[0][0].where).toMatchObject({
      employee: { departmentId: "d" },
      OR: [{ employeeId: "staff" }]
    });
    expect(db.salaryProfile.findMany).not.toHaveBeenCalled();
  });
  it("returns the corrected value for a company reader and skips superseded and unrelated data", async () => {
    const { service, db, cipher } = create();
    const profile = {
      employeeId: "target",
      effectiveFrom: new Date("2020-05-01"),
      sourceType: "contract",
      sourceId: "c",
      lines: [{ componentId: "sales", component: { kind: "salary", code: "QA_BASIC" }, amount: "1234567" }]
    };
    db.salaryProfile.findMany.mockResolvedValue([
      { ...profile, effectiveTo: new Date("2020-04-30") },
      { ...profile, employeeId: "other" },
      profile
    ]);
    expect((await service.directorySalaries(admin, ["c"])).c.total).toBe(1234567);
    expect(db.contract.findMany.mock.calls[0][0].where.OR).toBeUndefined();
    expect(cipher.decryptAmount).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(db.auditLog.create.mock.calls)).not.toContain("1234567");
  });
});
describe("CT-02/03/04 private editor", () => {
  it("groups unknown values without property collisions", () => {
    expect(countGroups(["A", "A", null, "constructor"])).toEqual({ A: 2, "Chưa cập nhật": 1, constructor: 1 });
  });
  it("requires the original employee and validates nested fields", () => {
    const form = { employeeId: "target" };
    expect(validateEditorContent(JSON.stringify({ form }), "target")).toBe(false);
    expect(() => validateEditorContent(JSON.stringify({ form }), "other")).toThrow(BadRequestException);
    expect(() => validateEditorContent(JSON.stringify({ form, salaryGroups: [{}] }), "target")).toThrow(BadRequestException);
    expect(() => validateEditorContent("{", "target")).toThrow(BadRequestException);
  });
  it("rechecks salary rights before decrypting and binds reads to the caller", async () => {
    const { service, db, cipher } = create(["permission.hrm-contracts.manage"]);
    expect(await service.editorDraft(user, "create")).toMatchObject({ stale: true });
    expect(db.contractFormDraft.findUnique.mock.calls[0][0].where.accountId_slot).toEqual({ accountId: "a", slot: "create" });
    expect(cipher.decrypt).not.toHaveBeenCalled();
    await expect(
      service.saveEditorDraft(user, {
        slot: "create",
        employeeId: "target",
        content: JSON.stringify({
          form: { employeeId: "target" },
          salaryGroups: [{ key: 1, effectiveFrom: "", insuranceSalary: "", note: "", lines: [] }]
        })
      })
    ).rejects.toThrow(ForbiddenException);
  });
});
