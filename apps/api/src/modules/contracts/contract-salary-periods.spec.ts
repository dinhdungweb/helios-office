import type { AuditService } from "../../common/audit/audit.service";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { salaryMonth } from "../attendance/attendance-template-finance";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { contractPayPeriods } from "./contract-salary-periods";
import { readContractSettings } from "./contract-settings";
import { ContractsService } from "./contracts.service";

jest.mock("./contract-settings", () => ({ readContractSettings: jest.fn() }));
const settings = readContractSettings as jest.Mock;
const date = (d: number) => new Date(Date.UTC(2026, 11, d));
const employee = { id: "e", departmentId: "qa" };
const contract = {
  employee, employeeId: "e", id: "c", startDate: date(1), endDate: date(24),
  status: "terminated", terminatedAt: date(21), createdById: "creator", basicSalary: "100",
  appendices: [{ id: "a", effectiveFrom: date(12), effectiveTo: date(19), salaryProfileId: "ap" }]
};
const salary = { sourceType: "contract", sourceId: "c", employeeId: "e", effectiveFrom: date(1), effectiveTo: null };
const appendix = { ...salary, sourceType: "appendix", sourceId: "a", effectiveFrom: date(12) };

describe("CT-16 payroll periods", () => {
  const findMany = jest.fn().mockResolvedValue([contract]);
  const db = { contract: { findMany } } as unknown as PrismaService;
  beforeEach(() => {
    jest.clearAllMocks();
    settings.mockResolvedValue({ excludeExpiredSalary: true });
  });

  it("leaves manual amounts and disabled policy untouched without fetching contracts", async () => {
    const manual = [{ ...salary, sourceType: "manual" }];
    expect(await contractPayPeriods(db, manual, date(25))).toBe(manual);
    expect(settings).not.toHaveBeenCalled();
    settings.mockResolvedValue({ excludeExpiredSalary: false });
    const originals = [salary, appendix];
    expect(await contractPayPeriods(db, originals, date(25))).toBe(originals);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("uses one batch and the earlier of source/profile ends, including the final covered day", async () => {
    const actual = await contractPayPeriods(db, [salary, appendix, { ...salary, effectiveTo: date(11) }], date(1));
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(actual.map(row => row.effectiveTo)).toEqual([date(21), date(19), date(11)]);
    expect(salary.effectiveTo).toBeNull();
    expect(await contractPayPeriods(db, [salary, appendix], date(21))).toHaveLength(1);
    expect(await contractPayPeriods(db, [salary, appendix], date(22))).toEqual([]);
  });

  it("removes appendix salary, allowance and insurance inputs from attendance totals after expiry", async () => {
    const rows = await contractPayPeriods(db, [{ ...appendix, insuranceSalary: "1500000", lines: [
      { amount: "2000000", component: { id: "basic", kind: "salary", code: "basic" } },
      { amount: "250000", component: { id: "lunch", kind: "allowance", code: "lunch", taxable: true } }
    ] }], date(1));
    const requested = new Set(["SALARY_TYPE_CB", "SALARY_ALLOW", "SALARY_ALLOW_LUNCH", "SALARY_ALLOW_TAX", "SALARY_PREMIUM"]);
    const pii = { decryptAmount: Number } as unknown as PiiCipherService;
    expect(salaryMonth(rows, "2026-12-19", pii, requested)).toEqual({
      SALARY_TYPE_CB: 2000000, SALARY_ALLOW: 250000, SALARY_ALLOW_LUNCH: 250000, SALARY_ALLOW_TAX: 250000, SALARY_PREMIUM: 1500000
    });
    expect(salaryMonth(rows, "2026-12-20", pii, requested)).toEqual({
      SALARY_TYPE_CB: 0, SALARY_ALLOW: 0, SALARY_ALLOW_LUNCH: 0, SALARY_ALLOW_TAX: null, SALARY_PREMIUM: null
    });
  });

  it("caps open appendices at parent expiry, dropping missing, invalid and mismatched owners", async () => {
    findMany.mockResolvedValueOnce([{ ...contract, status: "active", terminatedAt: null,
      appendices: [{ ...contract.appendices[0], effectiveTo: null }] }]);
    const result = await contractPayPeriods(db, [appendix, { ...salary, sourceId: null },
      { ...salary, sourceId: "deleted" }, { ...salary, employeeId: "other" }, { ...salary, effectiveFrom: date(25) }], date(1));
    expect(result).toEqual([{ ...appendix, effectiveTo: date(24) }]);
  });
});

describe("CT-16 restricted salary visibility", () => {
  function setup(actor: string | null, enabled: boolean, scopeGranted = true) {
    settings.mockResolvedValue({ allowSalaryView: enabled });
    const user = { account: { id: "user", employeeId: actor } } as AuthenticatedUser;
    const empty = { findMany: jest.fn().mockResolvedValue([]) };
    const db = {
      contract: { ...empty, findUnique: jest.fn().mockResolvedValue(contract) },
      department: empty, workplace: empty, jobTitle: empty, jobPosition: empty, employee: empty,
      salaryProfile: { findMany: jest.fn().mockResolvedValue([]) },
      storedFile: { findMany: jest.fn().mockResolvedValue([]) }, contractComment: empty, auditLog: { ...empty, create: jest.fn() }
    };
    const prisma = db as unknown as PrismaService;
    const scope = { resolve: async () => ({ level: "company" }), grantsFor: async () => scopeGranted ? [{}] : [] } as unknown as DataScopeService;
    const pii = { decryptAmount: Number } as unknown as PiiCipherService;
    const audit = { contextFields: () => ({}) } as unknown as AuditService;
    const salaries = new SalaryProfilesService(prisma, pii, scope, audit);
    jest.spyOn(salaries, "access").mockResolvedValue({ isSelf: false, canManage: false, canView: false });
    const service = new ContractsService(prisma, scope, audit, pii, salaries);
    return { db, detail: () => service.detail(user, "c") };
  }

  it.each(["creator", "e"])("restricts %s to this contract, excluding payroll history and salary files", async actor => {
    const { db, detail } = setup(actor, true);
    const result = await detail();
    expect(result.salary?.basicSalary).toBe(100);
    expect(result.permissions).toMatchObject({ canViewContractSalary: true, canViewSalary: false, canManageSalary: false });
    expect(db.salaryProfile.findMany.mock.calls[0][0].where).toEqual({
      employeeId: "e", OR: [{ sourceType: "contract", sourceId: "c" }, { sourceType: "appendix", sourceId: "a", id: "ap" }]
    });
    expect(db.storedFile.findMany.mock.calls[0][0].where.purpose.in).not.toContain("contract_generated_salary");
    expect(db.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "contract.salary.view", entityId: "c", actorId: actor });
  });

  it("CT-07 reads only the unit of a visible appendix allowance, never the catalogue amount", async () => {
    const { db, detail } = setup("e", true);
    const findMany = jest.fn().mockResolvedValue([{ id: "meal", unit: "day" }]);
    Object.assign(db, { contractComponentSettings: { findMany } });
    db.salaryProfile.findMany.mockResolvedValue([{ ...appendix, id: "ap", lines: [
      { componentId: "base", component: { kind: "salary" }, amount: "1276543" },
      { componentId: "meal", component: { kind: "allowance" }, amount: "120000" }
    ] }]);
    const data = await detail();
    expect(data.appendixAllowanceUnits).toEqual({ meal: "day" });
    expect(findMany).toHaveBeenCalledWith({
      where: { id: { in: ["meal"] }, unit: { not: null } }, select: { id: true, unit: true }
    });
    expect(data.permissions.canManageSalary).toBe(false);
  });

  it("CT-07 classifies hidden allowances by kind without fetching values, units or notes", async () => {
    const { db, detail } = setup("viewer", false);
    db.salaryProfile.findMany.mockResolvedValue([{ ...appendix, id: "ap", lines: [
      { component: { name: "Sales", kind: "salary" } }, { component: { name: "Meal", kind: "allowance" } }
    ] }]);
    const data = await detail();
    expect(data.maskedSalaryPeriods).toEqual([{
      appendixId: "a", effectiveFrom: "2026-12-12", names: ["Sales", "Meal"], allowanceNames: ["Meal"]
    }]);
    expect(data.appendixAllowanceUnits).toBeUndefined();
    expect(data.salaryProfiles).toEqual([]);
    expect(JSON.stringify(db.salaryProfile.findMany.mock.calls)).not.toMatch(/amount|note|gradeLevel|unit/i);
  });

  it("never bypasses contract scope or grants salary rights to unrelated viewers", async () => {
    await expect(setup("creator", true, false).detail()).rejects.toThrow("Không tìm thấy hợp đồng");
    for (const { db, detail } of [setup("other", true), setup(null, true)]) {
      const result = await detail();
      expect(result.salary).toBeNull();
      expect(result.salaryProfiles).toEqual([]);
      expect(result.maskedSalaryPeriods).toEqual([{ effectiveFrom: "2026-12-01", names: ["Lương cơ bản"] }]);
      expect(JSON.stringify(db.salaryProfile.findMany.mock.calls)).not.toMatch(/amount|note|gradeLevel|insuranceSalary/i);
    }
    expect((await setup("creator", false).detail()).salary).toBeNull();
  });
});
