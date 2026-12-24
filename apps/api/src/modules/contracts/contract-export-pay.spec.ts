import * as ExcelJS from "exceljs";
import { ExportsService } from "../../common/import-export/exports.service";
import { writeWorkbook } from "../../common/import-export/spreadsheet";
import { ContractExportHandler } from "./contract-export.handler";
import { exportCatalog } from "./contract-export-fields";
import { exportPay } from "./contract-export-pay";
import { ContractsService } from "./contracts.service";
import type { AuthenticatedUser } from "../auth/auth.types";

const user = { account: { id: "qa", adminRole: "system_admin" } } as AuthenticatedUser;
const ctx = { accountId: "qa", employeeId: null, scope: { level: "company" } as const };
const start = new Date("2024-01-01");
const components = [{ id: "sales", name: "Lương kinh doanh" }, { id: "meal", name: "Ăn ca" }];
const fields = ["code", "salaryText", "salaryRows", "salaryAmount", "allowanceAmount", "payTotal",
  "component:sales", "component:meal", "insuranceAmount"];
const input = { ids: "b,a,c", fields: JSON.stringify(fields), salaryIds: ["c"] };

function fixture() {
  const data = ["a", "b", "c"].map(id => ({
    id, code: id, status: "active", startDate: start, employeeId: id, employee: { department: {} },
    appendices: id === "a" ? [{ id: "app", salaryProfileId: "new" }] : [], contractType: { name: "QA" }
  }));
  const profile = {
    employeeId: "a", sourceType: "contract", sourceId: "a", effectiveFrom: start,
    lines: [{ componentId: "sales", component: { name: "Lương kinh doanh", kind: "salary" }, amount: "2000" }]
  };
  const db = {
    userAccount: { findUnique: async () => ({ ...user.account, accountStatus: "active" }) },
    salaryComponent: { findMany: jest.fn().mockResolvedValue(components) },
    department: { findMany: async () => [] },
    contract: {
      count: jest.fn().mockResolvedValue(3),
      findMany: jest.fn().mockImplementation(({ where, select }) => data.filter(r =>
        where.id.in.includes(r.id) && (select?.code || select?.appendices || r.id !== "c")))
    },
    salaryProfile: { findMany: jest.fn().mockResolvedValue([profile, {
      ...profile, sourceType: "appendix", id: "new", sourceId: "app", effectiveFrom: new Date("2024-06-01"),
      insuranceSalary: "800", lines: [
        { ...profile.lines[0], amount: "1234567" },
        { componentId: "meal", component: { name: "Ăn ca", kind: "allowance" }, amount: "300" }
      ]
    }]) },
    auditLog: { create: jest.fn() }
  };
  const scopes = { grantsFor: async () => [], resolve: async () => ctx.scope, employeeWhere: () => ({}) };
  const service = new ContractsService(db as never, scopes as never, { contextFields: () => ({}) } as never,
    { decryptAmount: Number } as never, {} as never);
  const handler = new ContractExportHandler(db as never, scopes as never, {} as never, service);
  return { db, service, handler };
}

describe("CT-15 salary export", () => {
  it("offers the two distinct position fields and a live component list and rejects stale selections", async () => {
    expect(exportCatalog(null)).toHaveLength(65);
    const catalog = exportCatalog(Array.from({ length: 120 }, (_, i) => ({ id: String(i).padStart(36, "0"), name: "QA" })));
    expect(catalog.filter(f => f.header === "Lương vị trí").map(f => f.kind)).toEqual(["char", "money"]);
    expect(catalog.findIndex(f => f.key === "salaryText")).toBe(6);
    const { handler, db } = fixture();
    expect(handler.parseParams({fields: JSON.stringify(catalog.map(f => f.key))}).fields).toHaveLength(catalog.length);
    await expect(handler.prepareExport(handler.parseParams({ ...input, fields: '["component:removed"]' }), user)).rejects.toMatchObject({status:400});
    db.contract.count.mockResolvedValue(2);
    await expect(handler.prepareExport(handler.parseParams(input), user)).rejects.toMatchObject({status:403});
    expect(db.salaryProfile.findMany).not.toHaveBeenCalled();
  });

  it("round trips mixed permissions, appendix, blank and missing cells in Trial order without leaking pay in audit", async () => {
    const { handler, db } = fixture();
    const params = await handler.prepareExport(handler.parseParams(input), user);
    expect(params.salaryIds).toEqual(["a", "b"]);
    const sheets = await handler.sheets(params, ctx);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Uint8Array.from(await writeWorkbook(sheets)).buffer);
    const tab = book.getWorksheet("Sheet1")!;
    expect(tab.getRow(1).values).toEqual([undefined, "Mã HĐ", "Lương vị trí", "Lương phụ cấp", "Lương vị trí",
      "Phụ cấp", "Tổng lương và phụ cấp", "Lương kinh doanh", "Ăn ca", "Lương đóng BHXH"]);
    expect(tab.getColumn(2).width).toBeCloseTo("Lương kinh doanh : 1,234,567đ".length * 1.2 + 2);
    expect(tab.getColumn(3).width).toBeCloseTo(" - Lương kinh doanh : 1,234,567đ".length * 1.2 + 2);
    const row = (n: number) => fields.map((_, i) => tab.getCell(n, i + 1).value);
    expect(row(2)).toEqual(["b", null, null, null, null, 0, null, null, null]);
    expect(row(3)).toEqual(["a", "Từ ngày 01/06/2024\nLương kinh doanh : 1,234,567đ\nĂn ca : 300đ",
      "Từ ngày 01/06/2024\n - Lương kinh doanh : 1,234,567đ\n - Ăn ca : 300đ", 1234567, 300, "1,234,867", 1234567, 300, 800]);
    expect(row(4)).toEqual(["c", null, null, ...Array(6).fill("******")]);
    expect(JSON.stringify([db.auditLog.create.mock.calls, params])).not.toContain("1234567");
    const [masked, readable] = db.salaryProfile.findMany.mock.calls.map(([query]) => query);
    expect(masked.where.OR[0].sourceId.in).toEqual(["c"]);
    expect(masked.select.lines.select).toEqual({ component: { select: { name: true, kind: true } } });
    expect(readable.where.OR[0].sourceId.in).toEqual(["a", "b"]);
  });

  it("masks every money column, including unused components, without decrypting or trusting client grants", async () => {
    const { handler, db, service } = fixture();
    const visible = jest.spyOn(service, "salaryExportIds").mockResolvedValue([]);
    const clear = jest.spyOn(service, "contractPay");
    const params = await handler.prepareExport(handler.parseParams(input), user);
    expect(params.salaryIds).toEqual([]);
    visible.mockResolvedValue(["a", "b", "c"]); // a grant after enqueue must not unmask a pending job
    const sheets = await handler.sheets(params, ctx);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Uint8Array.from(await writeWorkbook(sheets)).buffer);
    const tab = book.getWorksheet("Sheet1")!;
    expect(tab.getCell("B3").value).toBe("Từ ngày 01/06/2024\nLương kinh doanh : ******\nĂn ca : ******");
    expect(tab.getCell("C3").value).toBe("Từ ngày 01/06/2024\n - Lương kinh doanh : ******\n - Ăn ca : ******");
    for (let row = 2; row <= 4; row++)
      for (let col = 4; col <= 9; col++) expect(tab.getCell(row, col).value).toBe("******");
    expect(clear).not.toHaveBeenCalled();
    expect(JSON.stringify(db.salaryProfile.findMany.mock.calls)).not.toMatch(/amount|note|insuranceSalary|gradeLevel/i);
    await expect(handler.authorizeDownload(params, user)).resolves.toBeUndefined();
    db.contract.count.mockResolvedValue(2);
    await expect(handler.authorizeDownload(params, user)).rejects.toMatchObject({ status: 403 });
    await expect(handler.sheets(params, ctx)).rejects.toMatchObject({ status: 403 });
  });

  it("expands explicit Export all from the live catalog and keeps legacy requests separate", async () => {
    const { handler, service } = fixture();
    jest.spyOn(service, "salaryExportIds").mockResolvedValue([]);
    const params = await handler.prepareExport(handler.parseParams({ ids: input.ids, allFields: "1" }), user);
    expect(params.fields).toEqual(exportCatalog(components)
      .filter(f => !["insuranceAmount", "contractTypeCode"].includes(f.key)).map(f => f.key));
    expect(params.fields).toHaveLength(71);
    expect(params.salaryIds).toEqual([]);
    expect(handler.parseParams({ ids: input.ids })).toEqual({ ids: ["b", "a", "c"] });
    expect(() => handler.parseParams({ ...input, allFields: "1" })).toThrow();
    await expect(handler.authorizeDownload({ ...params, salaryIds: undefined }, user)).rejects.toMatchObject({ status: 403 });
  });

  it("preserves explicit zero, missing allowance and snapshot-only amounts", async () => {
    expect(exportPay({ cells: { salary: 0, "component:sales": 0 }, effectiveFrom: start, lines: [{ name: "A", amount: 0 }] }))
      .toMatchObject({ salaryAmount: 0, allowanceAmount: 0, "component:sales": 0, payTotal: 0 });
    const { db, service } = fixture();
    db.contract.findMany.mockResolvedValue([{ id: "old", appendices: [], startDate: start, basicSalary: "2000",
      allowances: [{ componentId: "meal", amount: "100", name: "Ăn ca" }] }]);
    expect(exportPay((await service.contractPay(user, ["old"])).old)).toMatchObject({
      salaryAmount: 2000, allowanceAmount: 100, "component:meal": 100, payTotal: "2,100"
    });
  });

  it("blocks revoked scope in the worker, job downloads and generic file access", async () => {
    const { handler, service, db } = fixture();
    const params = await handler.prepareExport(handler.parseParams(input), user);
    jest.spyOn(service, "salaryExportIds").mockResolvedValue(["a"]);
    await expect(handler.sheets(params, ctx)).rejects.toMatchObject({status:403});
    expect(db.salaryProfile.findMany).not.toHaveBeenCalled();
    const job = { type: "contracts", createdById: "qa", status: "ready", file: {status:"ready"}, params };
    const jobs = { findFirst: async () => job, findUnique: async () => job };
    const exports = new ExportsService({ exportJob: jobs } as never,
      { exportHandler: () => handler, assertAllowed: jest.fn() } as never, {} as never, {} as never, {} as never, {} as never, {} as never);
    await expect(exports.get(user, "job")).rejects.toMatchObject({status:403});
    await expect(exports.canReadFile(user, "file")).rejects.toMatchObject({status:403});
  });
});

it("CT-15 intersects the contract and salary scopes, including creator rights only when enabled", async () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const db = { contract: { findMany }, contractPolicy: { findUnique: jest.fn() } };
  const actor = { account: { id: "qa", adminRole: "user", employeeId: "me" } } as AuthenticatedUser;
  const scope = {
    grantsFor: async () => ["allowed"],
    resolve: async (_user: unknown, keys: string[]) => keys.includes("permission.salary.view") ? "pay" : "contracts",
    employeeWhere: (departmentId: string) => ({ departmentId })
  };
  const service = new ContractsService(db as never, scope as never, {} as never, {} as never, {} as never);
  for (const enabled of [false, true]) {
    db.contractPolicy.findUnique.mockResolvedValue({ allowSalaryView: enabled });
    await service.salaryExportIds(actor, ["x"]);
    expect(findMany).toHaveBeenLastCalledWith({
      where: {
        id: { in: ["x"] }, employee: { departmentId: "contracts" },
        OR: [{ employee: { departmentId: "pay" } }, { employeeId: "me" }, ...(enabled ? [{createdById:"me"}] : [])]
      },
      select: { id: true }
    });
  }
});
