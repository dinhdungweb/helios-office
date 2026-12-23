import { ContractImportController } from "./contract-import.controller";
import { ConfigService } from "@nestjs/config";
import { Workbook } from "exceljs";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { TransferContext } from "../../common/import-export/import-export.types";
import { readMappedSheet, validateMapping } from "../../common/import-export/spreadsheet";
import { recordFields, recordTemplate, readCells, parsePeriod, type Issue } from "./contract-sheet";
import { ContractSheetImports, RECORDS, SALARIES } from "./contract-sheet-imports";
import { ContractsService } from "./contracts.service";

const components = [
  { id: "gross", code: "g", name: "Lương cơ bản gross", kind: "salary" },
  { id: "phone", code: "p", name: "Điện thoại", kind: "allowance" }
];
const rights = ["permission.hrm-contracts.manage", "permission.salary.manage"];
const user = (keys: string[]) =>
  ({ account: { id: "a", adminRole: "user", effectivePermissionKeys: keys } }) as unknown as AuthenticatedUser;
const scope = { level: "company" as const, employeeIds: [], departmentIds: [] };
const mapping = {
  fromRow: 2,
  toRow: null,
  mapping: ["code", "effectiveFrom", "component:gross", "component:phone"].map((field, i) => ({ field, column: "ABCD"[i] }))
};
const ctx: TransferContext = { accountId: "a", employeeId: null, scope, jobId: "j", options: { ...mapping, salaryScope: scope } };
const salary = (amount: number, row = 2, date = "02/03/2098") => ({
  row,
  values: { code: "QA", "component:gross": amount, "component:phone": 45678, effectiveFrom: date }
});
function fixture() {
  const grants = jest.fn(async (_id: string, keys: string[]) => keys.map((key) => ({ key })));
  const db = {
    userAccount: { findUnique: async () => ({ id: "a", accountStatus: "active", adminRole: "user" }) },
    salaryComponent: { findMany: async () => components },
    employee: { count: async () => 1 },
    contract: {
      findMany: async () => [
        {
          id: "c",
          code: "QA",
          status: "active",
          employeeId: "e",
          employee: { fullName: "QA" },
          startDate: new Date("2098-03-01"),
          updatedAt: new Date("2026-12-01")
        }
      ]
    },
    salaryProfile: { findMany: jest.fn().mockResolvedValue([]) },
    $queryRaw: jest.fn(),
    $transaction: jest.fn()
  };
  db.$transaction.mockImplementation((run) => run(db));
  const registry = new ImportExportRegistry();
  const pii = new PiiCipherService(new ConfigService({ PII_ENCRYPTION_KEY: "ct15-test", PII_INDEX_KEY: "ct15-index" }));
  pii.onModuleInit();
  const write = jest.fn();
  const svc = new ContractSheetImports(
    db as unknown as PrismaService,
    registry,
    { grantsFor: grants, resolve: async () => scope, employeeWhere: () => ({}) } as unknown as DataScopeService,
    pii,
    { importSalaryPeriods: write } as unknown as ContractsService
  );
  svc.onModuleInit();
  return { svc, registry, db, grants, write, handler: svc.handler(true) };
}
describe("CT-15 mapped contract imports", () => {
  it("round trips the four Trial headers, widths, filter and an Excel date", async () => {
    const template = await recordTemplate(recordFields);
    const book = new Workbook();
    await book.xlsx.load(template.body as unknown as Parameters<typeof book.xlsx.load>[0]);
    const sheet = book.worksheets[0];
    expect(sheet.name).toBe("Sheet1");
    expect(sheet.rowCount).toBe(1);
    expect((sheet.getRow(1).values as unknown[]).slice(1)).toEqual(["Mã HĐ", "Nhân sự", "Tên hợp đồng", "Hiệu lực từ ngày"]);
    expect(sheet.columns.map((c) => c.width)).toEqual([6, 8.4, 14.4, 19.2]);
    expect(sheet.getCell("B1").font).toMatchObject({ bold: true, name: "Arial", size: 11 });
    expect(sheet.autoFilter).toBe("A1:D1");
    sheet.addRow(["QA", "0001", "Loại QA", new Date("2098-03-01")]);
    const options = {
      ...mapping,
      mapping: recordFields.filter((f) => f.required).map(({ key }, i) => ({ field: key, column: "ABCD"[i] }))
    };
    expect(validateMapping(options, recordFields)).toEqual([]);
    const rows = await readMappedSheet(Buffer.from(await book.xlsx.writeBuffer()), options);
    expect(readCells(rows[0])).toEqual({ code: "QA", employeeCode: "0001", contractTypeId: "Loại QA", startDate: "2098-03-01" });
  });
  it("hides import for viewers and omits salary fields without management rights", async () => {
    const { svc, registry } = fixture();
    expect(registry.available(user(["permission.hrm-contracts.view"])).imports).toHaveLength(0);
    await expect(svc.fields(user([rights[0]]), true)).rejects.toThrow();
    expect(await svc.fields(user([rights[0]]), false)).toHaveLength(21);
    expect(await svc.fields(user(rights), false)).toHaveLength(23);
    expect([RECORDS, SALARIES].map((key) => registry.importHandler(key).type)).toEqual([RECORDS, SALARIES]);
  });
  it("parses named amounts and rejects ambiguous columns", () => {
    const errors: Issue[] = [];
    expect(
      parsePeriod(
        { startDate: "2098-03-01", salary: "Lương cơ bản gross : 1,234,567đ", allowance: "Điện thoại : 45.678" },
        components,
        false,
        errors
      )?.lines.map((l) => l.amount)
    ).toEqual([1234567, 45678]);
    expect(errors).toEqual([]);
    parsePeriod({ salary: "1000" }, [...components, { ...components[0], id: "other" }], false, errors);
    expect(errors).toHaveLength(1);
  });
  it("keeps a whole contract out of replace when a sibling row is invalid", async () => {
    const { handler } = fixture();
    const validation = await handler.validate([salary(1234567), salary(-1, 3, "03/03/2098")], {
      ...ctx,
      options: { ...ctx.options, replace: true }
    });
    expect(validation.every((r) => r.errors?.length)).toBe(true);
    expect(JSON.stringify(validation)).not.toContain("1234567");
  });
  it("rechecks grants before decrypting or committing the same job", async () => {
    const { handler, grants, write } = fixture();
    const [r] = await handler.validate([salary(1234567)], ctx);
    expect(r.data?.sealed).toMatch(/^pii:/);
    const entries = [{ row: 2, data: r.data! }];
    grants.mockImplementation(async (_id, keys) => (keys.includes(rights[1]) ? [] : [{ key: rights[0] }]));
    await expect(handler.commit(entries, ctx)).rejects.toThrow();
    await expect(handler.previewRows!(entries, ctx)).rejects.toThrow();
    expect(write).not.toHaveBeenCalled();
  });
  it("writes two dates in one replacement, rejecting replay against a changed salary", async () => {
    const { handler, write, db } = fixture();
    const context = { ...ctx, options: { ...ctx.options, replace: true } };
    const rows = (await handler.validate([salary(100), salary(200, 3, "03/03/2098")], context)).map((r) => ({
      row: r.row,
      data: r.data!
    }));
    await handler.commit(rows, context);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][3]).toHaveLength(2);
    expect(write.mock.calls[0][4]).toBe(true);
    db.salaryProfile.findMany.mockResolvedValue([
      { employeeId: "e", id: "manual", sourceType: "manual", effectiveFrom: new Date("2098-03-02") }
    ]);
    await expect(handler.commit(rows, context)).rejects.toThrow();
    expect(write).toHaveBeenCalledTimes(1);
  });
});

describe("CT-15 import discovery and Trial error files", () => {
  it("requires both grants for salary discovery and preserves the standard catalog", () => {
    const { registry } = fixture();
    const types = (keys: string[]) => registry.available(user(keys)).imports.map((i) => i.type);
    expect(types(rights)).toEqual([RECORDS, SALARIES]);
    expect(types([rights[0]])).toEqual([RECORDS]);
    expect(types([rights[1]])).toEqual([]);
    expect(types(["permission.hrm-contracts.view"])).toEqual([]);
  });

  it("exports only rejected rows as editable Trial columns with literal values and Vietnamese dates", async () => {
    const { svc } = fixture();
    const fields = recordFields.filter((f) => f.required);
    const options = {
      mapping: fields.map((f, i) => ({ field: f.key, column: "ABCD"[i] })),
      labels: Object.fromEntries(fields.map((f) => [f.key, f.label]))
    };
    const db = {
      auditLog: { findMany: async () => [] },
      importJob: {
        findFirst: async () => ({ createdBy: { displayName: "QA" }, options, type: RECORDS })
      }
    };
    jest.spyOn(svc, "report").mockResolvedValue([
      { row: 2, name: "", cells: { code: "OK" }, issues: [] },
      {
        row: 3,
        name: "",
        cells: { code: "=1+1", employeeCode: "00001", contractTypeId: "QA", startDate: "2098-03-01" },
        issues: [{ column: "employeeCode", message: "Không nhận diện được" }]
      }
    ]);
    const controller = new ContractImportController(db as unknown as PrismaService, svc);
    const data = await controller.errors(user(rights), "QA");
    const book = new Workbook();
    await book.xlsx.load(Buffer.from(data.base64, "base64") as unknown as Parameters<typeof book.xlsx.load>[0]);
    const sheet = book.getWorksheet("Sheet1")!;
    expect(sheet.rowCount).toBe(2);
    expect((sheet.getRow(1).values as unknown[]).slice(1)).toEqual(["Mã HĐ", "Nhân sự", "Tên hợp đồng", "Hiệu lực từ ngày", "Lỗi"]);
    expect((sheet.getRow(2).values as unknown[]).slice(1)).toEqual(["=1+1", "00001", "QA", "01/03/2098", "Nhân sự chưa nhập"]);
    expect(sheet.getCell("A1").font).toMatchObject({ bold: true, name: "Calibri", size: 12 });
    expect(sheet.getCell("A2").formula).toBeUndefined();
  });
});

describe("CT-15 salary import parity", () => {
  it("reports a single code error for an inaccessible or missing contract, even with malformed amounts", async () => {
    const { handler, write } = fixture();
    const rows = ["NO-SUCH-CODE", ""].map((code, i) => ({
      row: i + 2,
      values: { ...salary(-8).values, code, effectiveFrom: "31/02/2098" }
    }));
    const result = await handler.validate(rows, ctx);
    expect(result.map((r) => r.errors?.map((e) => e.message))).toEqual([
      ["Mã hợp đồng không tồn tại"],
      ["Mã hợp đồng bắt buộc phải nhập"]
    ]);
    expect(write).not.toHaveBeenCalled();
  });

  it("retains the old note, omitted pay items and explicit zero only when merging the same period", async () => {
    const insert = jest.fn().mockResolvedValue({ id: "period" });
    const service = new ContractsService(
      {} as PrismaService, {} as DataScopeService, {} as ConstructorParameters<typeof ContractsService>[2],
      { decryptAmount: () => 195000 } as unknown as PiiCipherService,
      { insert } as unknown as ConstructorParameters<typeof ContractsService>[4]
    );
    const tx = {
      $queryRaw: jest.fn(),
      contract: { findFirstOrThrow: async () => ({
        id: "c", startDate: new Date("2098-06-01"), employee: { positionId: null }, positionId: null
      }) },
      salaryProfile: {
        findMany: async () => [{
          id: "old", sourceType: "contract", sourceId: "c", effectiveFrom: new Date("2098-06-05"),
          note: "QA-15 A", lines: [{ componentId: "phone", amount: "sealed" }]
        }],
        update: jest.fn()
      },
      auditLog: { create: jest.fn() }
    } as unknown as Parameters<typeof service.importSalaryPeriods>[0];
    for (const replace of [false, true]) {
      await service.importSalaryPeriods(tx, "c", "e", [
        { effectiveFrom: "2098-06-05", note: "QA-15 D", lines: [{ componentId: "gross", amount: 0 }] }
      ], replace, { accountId: "a", employeeId: null });
    }
    expect(insert.mock.calls[0][2]).toMatchObject({
      note: "QA-15 A", lines: [{ componentId: "gross", amount: 0 }, { componentId: "phone", amount: 195000 }]
    });
    expect(insert.mock.calls[1][2]).toMatchObject({
      note: "QA-15 D", lines: [{ componentId: "gross", amount: 0 }]
    });
  });

  it("exports the five mapped salary columns and a readable error without markup", async () => {
    const { svc } = fixture();
    const labels = { code: "Mã HĐ", effectiveFrom: "Từ ngày", "component:gross": "Lương cơ bản gross", "component:phone": "Điện thoại", note: "Ghi chú" };
    const options = { mapping: Object.keys(labels).map((field, i) => ({ field, column: "ABCDE"[i] })), labels };
    const db = {
      auditLog: { findMany: async () => [] },
      importJob: { findFirst: async () => ({ createdBy: { displayName: "QA" }, options, type: SALARIES }) }
    };
    jest.spyOn(svc, "report").mockResolvedValue([{
      row: 4, name: "", cells: { code: "QA-NO-CONTRACT-SAL23", effectiveFrom: "2098-07-07", "component:gross": "99999", "component:phone": "12345", note: "QA-15 C" },
      issues: [{ column: "code", message: "Mã hợp đồng không tồn tại" }]
    }]);
    const controller = new ContractImportController(db as unknown as PrismaService, svc);
    const data = await controller.errors(user(rights), "salary");
    const book = new Workbook();
    await book.xlsx.load(Buffer.from(data.base64, "base64") as unknown as Parameters<typeof book.xlsx.load>[0]);
    const sheet = book.getWorksheet("Sheet1")!;
    expect((sheet.getRow(1).values as unknown[]).slice(1)).toEqual([...Object.values(labels), "Lỗi"]);
    expect((sheet.getRow(2).values as unknown[]).slice(1)).toEqual([
      "QA-NO-CONTRACT-SAL23", "07/07/2098", "99999", "12345", "QA-15 C", "Mã hợp đồng không tồn tại"
    ]);
  });

  it("exports missing salary values as blank Excel cells while preserving explicit zero", async () => {
    const { svc } = fixture();
    const labels = { code: "Mã HĐ", "component:gross": "Lương cơ bản", "component:phone": "Điện thoại" };
    const options = { mapping: Object.keys(labels).map((field, i) => ({ field, column: "ABC"[i] })), labels };
    const db = {
      auditLog: { findMany: async () => [] },
      importJob: { findFirst: async () => ({ createdBy: { displayName: "QA" }, options, type: SALARIES }) }
    };
    jest.spyOn(svc, "report").mockResolvedValue([{
      row: 2, name: "", cells: { code: "", "component:gross": "0" },
      issues: [{ column: "code", message: "Mã hợp đồng bắt buộc phải nhập" }]
    }]);
    const controller = new ContractImportController(db as unknown as PrismaService, svc);
    const data = await controller.errors(user(rights), "salary");
    const book = new Workbook();
    await book.xlsx.load(Buffer.from(data.base64, "base64") as unknown as Parameters<typeof book.xlsx.load>[0]);
    const sheet = book.getWorksheet("Sheet1")!;
    expect(sheet.getCell("A2").value).toBeNull();
    expect(sheet.getCell("B2").value).toBe("0");
    expect(sheet.getCell("C2").value).toBeNull();
    expect(sheet.getCell("D2").value).toBe("Mã hợp đồng bắt buộc phải nhập");
  });
});
