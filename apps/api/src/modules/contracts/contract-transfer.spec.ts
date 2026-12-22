import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import { readSheet, writeSheet } from "../../common/import-export/spreadsheet";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { ContractExportHandler } from "./contract-export.handler";
import { ContractImportHandler } from "./contract-import.handler";
import type { ContractsService } from "./contracts.service";

const context = { accountId: "hr", employeeId: "hr-employee", scope: { level: "company" } as const };
const newScope = { level: "department", departmentIds: ["hr"], employeeIds: [] } as const;
const row = (number: number, values: Record<string, string> = {}) => ({
  row: number,
  values: { employeeCode: "e1", contractTypeCode: "one-month", startDate: "01/01/2027", ...values }
});

function setup() {
  const employee = { id: "employee-1", code: "E1" };
  const type = { id: "type-1", code: "ONE-MONTH", status: "active", durationMonths: 1 };
  const prisma = {
    userAccount: { findUnique: jest.fn().mockResolvedValue({ id: "hr", accountStatus: "active", employee: { id: "hr-employee" } }) },
    employee: { findMany: jest.fn().mockResolvedValue([employee]) },
    department: { findMany: jest.fn().mockResolvedValue([]) },
    contractType: { findMany: jest.fn().mockResolvedValue([type]) },
    contract: { findMany: jest.fn().mockResolvedValue([]) },
    $queryRaw: jest.fn().mockResolvedValue([]),
    $transaction: jest.fn()
  };
  prisma.$transaction.mockImplementation((action) => action(prisma));
  const scopes = {
    grantsFor: jest.fn().mockResolvedValue([{ key: "permission.hrm-contracts.manage" }]),
    resolve: jest.fn().mockResolvedValue(newScope),
    employeeWhere: jest.fn((scope: ResolvedScope) => scope.level === "company" ? {} : { departmentId: { in: scope.departmentIds } })
  };
  const insertImported = jest.fn();
  const registry = new ImportExportRegistry();
  const db = prisma as unknown as PrismaService;
  const access = scopes as unknown as DataScopeService;
  return {
    prisma, scopes, insertImported, type,
    importer: new ContractImportHandler(db, access, registry, { insertImported } as unknown as ContractsService),
    exporter: new ContractExportHandler(db, access, registry)
  };
}

describe("contract transfers", () => {
  it("normalizes valid metadata and reports overlap, duplicate codes and out-of-scope employees", async () => {
    const { importer } = setup();
    const results = await importer.validate([
      row(2, { code: "HD-01" }),
      row(3, { startDate: "31/01/2027" }),
      row(4, { startDate: "01/02/2027", code: "hd-01" }),
      row(5, { employeeCode: "outside" }),
      row(6, { startDate: "31/02/2027" })
    ], context);
    expect(results[0].data?.resolved).toEqual({ employeeId: "employee-1", contractTypeId: "type-1", endDate: "2027-01-31" });
    expect(results.slice(1).map((item) => item.errors?.map(({ column }) => column))).toEqual([
      ["startDate"], ["code"], ["employeeCode"], ["startDate"]
    ]);
  });

  it("rechecks the selected type after preview before writing", async () => {
    const { importer, prisma, type, insertImported } = setup();
    const [preview] = await importer.validate([row(2)], context);
    prisma.contractType.findMany.mockResolvedValue([{ ...type, durationMonths: 2 }]);
    await expect(importer.commit([{ row: 2, data: preview.data! }], context)).rejects.toMatchObject({ status: 409 });
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(insertImported).not.toHaveBeenCalled();
  });

  it("refuses imports and exports when permission is revoked after enqueue", async () => {
    const { importer, exporter, scopes, prisma } = setup();
    scopes.grantsFor.mockResolvedValue([]);
    await expect(importer.commit([], context)).rejects.toMatchObject({ status: 403 });
    await expect(exporter.rows({}, context)).rejects.toMatchObject({ status: 403 });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.contract.findMany).not.toHaveBeenCalled();
  });

  it("limits exported rows by selection and current scope, without selecting salary data", async () => {
    const { exporter, prisma } = setup();
    const record = {
      id: "contract-1", code: "HD-01", type: "labor", status: "active", departmentId: null, signedDate: null,
      startDate: new Date("2020-01-01"), endDate: new Date("2020-01-31"), terminatedAt: null,
      createdAt: new Date("2019-12-01"), contractType: { code: "ONE-MONTH", name: "Một tháng" },
      employee: { code: "E1", fullName: "Nhân sự thử", department: { name: "Nhân sự" } }
    };
    prisma.contract.findMany.mockResolvedValue([record, { ...record, id: "contract-2", endDate: null, code: "HD-02" }]);
    const result = await exporter.rows(exporter.parseParams({ ids: "contract-1,contract-1", status: "ended" }), context);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ code: "HD-01", status: "Hết hiệu lực", contractTypeCode: "ONE-MONTH" });
    const query = prisma.contract.findMany.mock.calls[0][0];
    expect(query.where).toEqual({ employee: { AND: [{}, { departmentId: { in: ["hr"] } }] }, id: { in: ["contract-1"] } });
    expect(query.select.salaryProfiles).toBeUndefined();
    expect(query.select.salaryAmount).toBeUndefined();
  });
});

it("CT-15 accepts a large ordered directory and never treats invalid IDs as an unrestricted export", () => {
  const { exporter } = setup();
  const ids = Array.from({ length: 5_001 }, (_, i) => "contract-" + i);
  expect(exporter.parseParams({ ids: ids.join(",") }).ids).toEqual(ids);
  for (const invalid of ["", "a,,b", ["a"], "a,!", Array(50_001).fill("a").join(",")]) {
    expect(() => exporter.parseParams({ ids: invalid })).toThrow("Danh sách hợp đồng");
  }
});

it("CT-15 writes the directory order to XLSX across pages, ignoring duplicate and inaccessible IDs", async () => {
  const { exporter, prisma } = setup();
  const records = Array.from({ length: 53 }, (_, i) => ({
    id: "id-" + i, code: "HD-" + i, type: "labor", status: "active",
    startDate: new Date("2024-01-01"), endDate: null, terminatedAt: null,
    contractType: { code: "labor", name: "Lao động" },
    employee: { code: "E" + i, fullName: "QA", department: { name: "QA" } }
  }));
  prisma.contract.findMany.mockResolvedValue(records);
  const ordered = [...records].reverse();
  const ids = ["id-52", "no-longer-visible", ...ordered.map(r => r.id)].join(",");
  const rows = await exporter.rows(exporter.parseParams({ ids }), context);
  const file = await writeSheet(exporter.title, exporter.columns, rows);
  const sheet = await readSheet(file, exporter.columns);
  expect(sheet.rows.map(r => r.values.code)).toEqual(ordered.map(r => r.code));
  expect(rows[0]).not.toHaveProperty("id");
  expect(prisma.contract.findMany.mock.calls[0][0].select.id).toBe(true);
});

it("CT-15 preserves the relative order of selected contracts after applying status filters", async () => {
  const { exporter, prisma } = setup();
  const record = {
    type: "labor", status: "active", startDate: new Date("2020-01-01"), endDate: new Date("2020-12-31"),
    contractType: { code: "labor", name: "Lao động" },
    employee: { code: "QA", fullName: "QA", department: { name: "QA" } }
  };
  prisma.contract.findMany.mockResolvedValue([
    { ...record, id: "a", code: "A" }, { ...record, id: "b", code: "B", endDate: null }, { ...record, id: "c", code: "C" }
  ]);
  const rows = await exporter.rows(exporter.parseParams({ ids: "c,b,a", status: "ended" }), context);
  expect(rows.map(r => r.code)).toEqual(["C", "A"]);
  expect((await exporter.rows({}, context)).map(r => r.code)).toEqual(["A", "B", "C"]);
});

it("CT-01 exports the catalog name and preserves the original code for legacy contracts", async () => {
  const { exporter, prisma } = setup();
  prisma.contractType.findMany.mockResolvedValue([{ code: "fixed_term", name: "Hợp đồng xác định thời hạn" }]);
  prisma.contract.findMany.mockResolvedValue([{
    code: "C1", type: "fixed_term", contractType: null, status: "active", startDate: new Date("2020-01-01"),
    employee: { code: "QA", department: { name: "QA" } }
  }]);
  expect(await exporter.rows({}, context)).toMatchObject([{
    contractTypeCode: "fixed_term", contractType: "Hợp đồng xác định thời hạn"
  }]);
});
