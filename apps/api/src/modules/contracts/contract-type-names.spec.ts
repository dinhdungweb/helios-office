import type { AuthenticatedUser } from "../auth/auth.types";
import { ContractsService } from "./contracts.service";
import { legacyContractTypeNames } from "./contract-type-names";

const admin = { account: { id: "hr", employeeId: "staff", adminRole: "system_admin" } } as AuthenticatedUser;
const label = "Hợp đồng không xác định thời hạn";

it("CT-01/02 resolves only unlinked visible codes in one batch and groups by the same label as the directory", async () => {
  const base = {
    type: "indefinite", contractType: null, status: "active", appendices: [],
    createdAt: new Date("2020-01-01"), startDate: new Date("2020-01-01"), endDate: null,
    employee: { id: "staff", code: "QA", department: { name: "QA" }, status: "active" }
  };
  const rows = [base, base, { ...base, type: "custom" },
    { ...base, contractType: { id: "id", code: "new", name: "Liên kết", isProbation: true } }
  ].map((row, i) => ({ ...row, id: String(i), code: "C" + i, employeeId: String(i) }));
  const empty = { findMany: async () => [] };
  const contractType = { findMany: jest.fn().mockResolvedValue([{ code: "indefinite", name: label }]) };
  const db = {
    contract: { findMany: async () => rows }, contractType, department: empty, employee: empty,
    jobPosition: empty, jobTitle: empty, jobLevel: empty, workplace: empty, auditLog: empty
  };
  const scope = { resolve: async () => ({ level: "company" }), employeeWhere: () => ({}) };
  const service = new ContractsService(db as never, scope as never, {} as never, {} as never, {} as never);
  const list = await service.list(admin, {});
  expect(list.map(r => r.contractType.name)).toEqual([label, label, "custom", "Liên kết"]);
  expect(list[0].contractType).toEqual({ id: null, code: "indefinite", name: label, isProbation: false });
  expect(contractType.findMany).toHaveBeenCalledTimes(1);
  expect(contractType.findMany).toHaveBeenCalledWith({
    where: { code: { in: ["indefinite", "custom"] } }, select: { code: true, name: true }
  });
  expect((await service.mine(admin)).map(r => r.contractType)).toEqual(list.map(r => r.contractType));
  expect(await service.directoryStatistics(admin, { widgets: [{ id: "types" }] })).toEqual({
    types: { [label]: 2, custom: 1, "Liên kết": 1 }
  });
});

it("skips catalog lookups for linked contracts and draft rows without a type", async () => {
  const findMany = jest.fn();
  await legacyContractTypeNames({ contractType: { findMany } } as never, [{ type: "old", contractType: { name: "New" } }, {}]);
  expect(findMany).not.toHaveBeenCalled();
});
