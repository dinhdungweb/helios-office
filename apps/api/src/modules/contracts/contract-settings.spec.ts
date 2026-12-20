import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { contractNumber, formatContractNumber, numberingOrg } from "./contract-number";
import { defaultContractSettings, directContractPolicy } from "./contract-settings";
import { ContractSettingsService } from "./contract-settings.service";

const settings = { ...defaultContractSettings, pattern: "{person_code}-{contract_count}-{count,5}", counter: 267, allowCodeEdit: false };
const context = { startDate: "2026-11-09", employeeId: "e", actorId: "author", type: { code: "HDTV", isProbation: true } };
const parent = { id: "root", code: "COMP", parentId: null, departmentType: null, permissionStructure: "department" };
const branch = { ...parent, id: "branch", code: "HN", parentId: parent.id, departmentType: "Chi nhánh" };
const org = [parent, branch, { ...parent, id: "team", code: "DEV", parentId: branch.id }];
const admin = { account: { adminRole: "system_admin", employeeId: "author", id: "a" } } as AuthenticatedUser;

function fixture() {
  const db = {
    $queryRaw: jest.fn(), $transaction: jest.fn(),
    employee: {
      findMany: jest.fn().mockResolvedValue([{ id: "e", code: "NV01", attendanceCode: "999", departmentId: "team" },
        { id: "author", code: "A01", departmentId: "branch" }]), count: jest.fn().mockResolvedValue(4)
    },
    department: { findMany: jest.fn().mockResolvedValue(org) },
    contract: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue(null) },
    contractPolicy: { findUnique: jest.fn().mockResolvedValue(null), update: jest.fn(), upsert: jest.fn().mockResolvedValue({ updatedAt: new Date() }) },
    auditLog: { create: jest.fn() }
  };
  db.$transaction.mockImplementation(fn => fn(db));
  const service = new ContractSettingsService(db as unknown as PrismaService, { grantsFor: async () => [{ scope: "department" }] } as unknown as DataScopeService);
  return { db, tx: db as unknown as Prisma.TransactionClient, service };
}

describe("CT-16 settings, preview and reservation", () => {
  it("protects company settings, validates the format, writes an audit and rejects stale saves", async () => {
    const { service, db } = fixture();
    await expect(service.get({ account: { id: "local" } } as AuthenticatedUser)).rejects.toThrow(ForbiddenException);
    await expect(service.save(admin, { ...settings, pattern: "{unknown}" })).rejects.toThrow(BadRequestException);
    await service.save(admin, settings);
    expect(db.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorAccountId: "a", action: "contract.settings.create" }) }));
    db.contractPolicy.findUnique.mockResolvedValue({ ...settings, updatedAt: new Date() });
    await expect(service.save(admin, settings)).rejects.toThrow(ConflictException);
    expect(db.contractPolicy.upsert).toHaveBeenCalledTimes(1);
  });

  it("uses the Trial counter convention without consuming previews, skips occupied numbers and locks manual edits", async () => {
    const { db, tx } = fixture();
    expect(await contractNumber(tx, settings, context, true)).toBe("NV01-01-00268");
    expect(db.contractPolicy.update).not.toHaveBeenCalled();
    db.contract.findUnique.mockResolvedValue({ id: "existing" });
    db.contract.findMany.mockResolvedValue([{ code: "NV01-01-00268" }, { code: "NV01-01-00269" }]);
    expect(await contractNumber(tx, settings, context)).toBe("NV01-01-00270");
    expect(db.contractPolicy.update).toHaveBeenCalledWith(expect.objectContaining({ data: { counter: 270 } }));
    await expect(contractNumber(tx, settings, { ...context, custom: "override" })).rejects.toThrow(BadRequestException);
  });

  it("resolves company, branch, staff, contract type and effective dates", async () => {
    const { tx } = fixture();
    const pattern = '{user_person_code}-{user_branch_code}-{user_department_code}-{user_company_code}-{department_code}-{branch_code}-{branch_count}-{contract_type}-{contract_type_code}-{attendance_code}-{date_start,"d/m/y"}';
    expect(await contractNumber(tx, { ...settings, pattern }, context, true)).toBe("A01-HN-HN-COMP-DEV-HN-4-THUVIEC-HDTV-999-09/11/26");
    expect(numberingOrg(new Map([[parent.id, { ...parent, parentId: parent.id }]]), parent.id).company).toBe("COMP");
  });

  it("keeps legacy numbering and rejects direct creation while approval is active", async () => {
    const { db, tx } = fixture();
    expect(await contractNumber(tx, defaultContractSettings, context)).toBe("HĐ-2026-0001");
    db.contractPolicy.findUnique.mockResolvedValue({ ...settings, requireApproval: true });
    await expect(directContractPolicy(tx)).rejects.toThrow(ConflictException);
  });

  it.each(["{count,0}", "{count,9999}", "{count,2,3}", "{date,no}", "{{count}}", "{count", "bad}"])("rejects invalid syntax %s", pattern => {
    expect(() => formatContractNumber(pattern)).toThrow(BadRequestException);
  });
});
