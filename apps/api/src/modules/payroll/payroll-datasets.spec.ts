import * as ExcelJS from "exceljs";
import { compilePayrollExpression, PayrollDecimal, type PayrollScalar } from "./payroll-expression";
import { readPayrollDataset } from "./payroll-dataset-import";
import { payrollCycleContext, payrollDependents, sealPayrollRows } from "./payroll-datasets";
import { PayrollDatasetsController } from "./payroll-datasets.controller";
import { payrollSystemKeys } from "./payroll-system-keys";
import { previewPayrollTemplate, validatePayrollTemplateColumns } from "./payroll-template-preview";

const run = (formula: string, values: Record<string, PayrollScalar> = {}, context = {}) =>
  compilePayrollExpression(formula).evaluate(new Map(Object.entries(values)), context).toString();
const data = new Map([["DATA_PC", {
  columns: ["Mã nhân viên", "Phòng ban", "Loại HĐ", "Thưởng  KPI", "Ghi chú"],
  rows: [["NV01", "Kho", "Chính thức", "500000", "a"], ["NV02", "Kho", "Thử việc", "200000", ""], ["12", "Bếp", "Chính thức", "", "b"]]
}]]);

describe("SA_PIT", () => {
  it.each([
    ["10000000", "500000"], ["30000000", "2500000"], ["60000000", "8500000"], ["100000000", "20500000"], ["120000000", "27500000"], ["0", "0"], ["-5", "0"]
  ])("uses the five 2026 brackets for %s", (income, tax) => expect(run(`SA_PIT(${income})`, {}, { month: "2026-01" })).toBe(tax));

  it.each([["10000000", "750000"], ["18000000", "1950000"], ["32000000", "4750000"], ["52000000", "9750000"], ["80000000", "18150000"], ["90000000", "21650000"]])(
    "keeps the seven brackets before 2026 for %s", (income, tax) => expect(run(`SA_PIT(${income})`, {}, { month: "2025-12" })).toBe(tax));
});

describe("imported data functions", () => {
  const get = (formula: string, values: Record<string, PayrollScalar> = {}) => run(formula, values, { data });
  it("filters rows with DATA_FIELD, && and ||", () => {
    const values = { BO_PHAN: "kho", LOAI_HD: "Thử việc" };
    expect(get('GET_DATA_VALUE("data_pc", "Thưởng KPI", DATA_FIELD("Phòng ban") = BO_PHAN && DATA_FIELD("Loại HĐ") = LOAI_HD)', values)).toBe("200000");
    expect(get('SUM_DATA_VALUE("DATA_PC", "Thưởng KPI", DATA_FIELD("Phòng ban") = "Bếp" || DATA_FIELD("Phòng ban") = BO_PHAN)', values)).toBe("700000");
  });
  it("aggregates numbers, skips empty cells and gives 0 without a match", () => {
    expect(get('MIN_DATA_VALUE("DATA_PC", "Thưởng KPI")')).toBe("200000");
    expect(get('MAX_DATA_VALUE("DATA_PC", "Thưởng KPI")')).toBe("500000");
    expect(get('AVG_DATA_VALUE("DATA_PC", "Thưởng KPI")')).toBe("350000");
    expect(get('GET_DATA_VALUE("DATA_PC", "Thưởng KPI", DATA_FIELD("Mã nhân viên") = "NV99")')).toBe("0");
    expect(get('GET_DATA_VALUE("DATA_PC", "Phòng ban", DATA_FIELD("Mã nhân viên") = 12)')).toBe("Bếp");
    expect(get('SUM_DATA_VALUE("DATA_PC", "Thưởng KPI", DATA_FIELD("Thưởng KPI") < 300000)')).toBe("200000");
  });
  it("reports a missing dataset, column or number", () => {
    expect(() => get('GET_DATA_VALUE("DATA_X", "Thưởng KPI")')).toThrow("Chưa import dữ liệu có từ khóa DATA_X");
    expect(() => get('GET_DATA_VALUE("DATA_PC", "Lương")')).toThrow('không có cột "Lương"');
    expect(() => get('SUM_DATA_VALUE("DATA_PC", "Ghi chú")')).toThrow("không phải số");
    expect(() => compilePayrollExpression('DATA_FIELD("A") = 1')).toThrow("chỉ dùng trong điều kiện");
    expect(() => compilePayrollExpression('GET_DATA_VALUE(A, "B")')).toThrow("ngoặc kép");
  });
  it("gives && a lower priority than comparisons", () => {
    expect(run("IF(A > 1 && A < 5 || A = 9, 1, 0)", { A: new PayrollDecimal(9) })).toBe("1");
    expect(run("IF(A > 1 && A < 5, 1, 0)", { A: new PayrollDecimal(9) })).toBe("0");
  });
});

it("computes tax after dependents and lets formulas use the personnel code", () => {
  const columns = [
    { key: "GROSS", label: "Thu nhập", source: "import", aggregate: "sum" },
    { key: "NPT", label: "Số người phụ thuộc", source: "system", value: "NUMBER_DEPENDENT", aggregate: "last" },
    { key: "KPI", label: "Thưởng", source: "formula", value: 'GET_DATA_VALUE("DATA_PC", "Thưởng KPI", DATA_FIELD("Mã nhân viên") = PERSONNEL_CODE)', aggregate: "sum" },
    { key: "TAX", label: "Thuế", source: "formula", value: "SA_PIT(GROSS + KPI - 15500000 - NPT * 6200000)", aggregate: "sum" }
  ] as Parameters<typeof validatePayrollTemplateColumns>[0];
  expect(validatePayrollTemplateColumns(columns)).toHaveLength(4);
  const result = previewPayrollTemplate({ columns, segments: [{ systemValues: { NUMBER_DEPENDENT: "2" }, importedValues: { GROSS: "47400000" } }] }, [],
    { month: "2026-12", data, person: { PERSONNEL_CODE: "NV01" } });
  expect(result.totals.TAX).toBe("1500000");
  expect(() => validatePayrollTemplateColumns([{ ...columns[1], aggregate: "sum" }])).toThrow("hàng cuối cùng");
});

const pii = { encrypt: (value: string) => `c:${value}`, decrypt: (value: string) => value.slice(2) } as never;

it("prefers a cycle dataset over the template one and skips the query when unused", async () => {
  const row = (owner: object, value: string) => ({ templateId: null, cycleId: null, ...owner, keyword: "D", columns: ["A"], rowsCipher: sealPayrollRows(pii, [[value]]) });
  const tx = { payrollCycle: { findUniqueOrThrow: jest.fn().mockResolvedValue({ templateId: "t" }) },
    payrollDataset: { findMany: jest.fn().mockResolvedValue([row({ cycleId: "c" }, "2"), row({ templateId: "t" }, "1")]) } };
  const end = new Date("2026-12-31");
  const column = (value: string) => [{ key: "X", label: "X", source: "formula", value, aggregate: "sum" }] as never;
  expect((await payrollCycleContext(tx as never, pii, "c", end, column('GET_DATA_VALUE("D","A")'), async () => true)).data?.get("D")?.rows).toEqual([["2"]]);
  tx.payrollDataset.findMany.mockClear();
  expect(await payrollCycleContext(tx as never, pii, "c", end, column("1+1"), async () => true)).toEqual({ month: "2026-12" });
  expect(tx.payrollDataset.findMany).not.toHaveBeenCalled();
});

describe("SA_* reads other payrolls", () => {
  const person = (id: string, code: string) => ({ id, code, fullName: code, position: null });
  const item = (id: string, code: string, totals: object) => ({ employeeId: id, amountsCipher: null, grossAmount: null, netAmount: new PayrollDecimal(7), importedDataCipher: null,
    calculationCipher: `c:${JSON.stringify({ inputs: [], segments: [], totals })}`, employee: person(id, code) });
  const items = [item("e1", "NV01", { LUONG: "100", KHO: "Kho" }), item("e2", "0012", { LUONG: "300", KHO: "Bếp" })];
  const column = (value: string) => [{ key: "X", label: "X", source: "formula", value, aggregate: "last" }] as Parameters<typeof previewPayrollTemplate>[0]["columns"];
  function setup(cycles = [{ id: "old", name: "Lương 11/2026" }]) {
    return { payrollCycle: { findMany: jest.fn().mockResolvedValue(cycles) },
      payrollItem: { findMany: jest.fn().mockImplementation(async ({ where }) => items.filter(({ employeeId }) => !where.employeeId || where.employeeId === employeeId)) } };
  }
  async function calculate(formula: string, tx = setup(), covers = true) {
    const context = await payrollCycleContext(tx as never, pii, "now", new Date("2026-12-31"), column(formula), async () => covers, "e1");
    return previewPayrollTemplate({ columns: column(formula), segments: [{ systemValues: {}, importedValues: {} }] }, [], context).totals.X;
  }

  it.each([
    ['SA_SUM("LUONG_VP", "-1", LUONG)', "400"], ['SA_AVG("luong_vp", -1, LUONG, )', "200"], ['SA_MIN("LUONG_VP", "-1", LUONG)', "100"], ['SA_MAX("LUONG_VP", "-1", LUONG)', "300"],
    ['SA_COUNT("LUONG_VP", "-1", LUONG)', "2"], ['SA_VALUE("LUONG_VP", "-1", LUONG) * 2', "200"], ['SA_SUM("LUONG_VP", "-1", THUC_LINH)', "14"],
    ['SA_SUM("LUONG_VP", "-1", LUONG, LUONG > 150 && KHO = "bếp")', "300"], ['SA_SUM("LUONG_VP", "-1", LUONG, PERSONNEL_CODE = "0012")', "300"]
  ])("computes %s", async (formula, expected) => {
    const tx = setup();
    expect(await calculate(formula, tx)).toBe(expected);
    expect(tx.payrollCycle.findMany.mock.calls[0][0].where.periodStart).toEqual({ gte: new Date("2026-11-01"), lt: new Date("2026-12-01") });
  });
  it("gives 0 without that payroll and names a missing column", async () => {
    expect(await calculate('SA_SUM("LUONG_VP", "-1", LUONG) + SA_VALUE("LUONG_VP", "-1", LUONG)', setup([]))).toBe("0");
    await expect(calculate('SA_SUM("LUONG_VP", "-1", KPI)')).rejects.toThrow("không có cột KPI");
  });
  it("needs the whole payroll for totals, only the own line for SA_VALUE, and never reads itself", async () => {
    await expect(calculate('SA_SUM("LUONG_VP", "-1", LUONG)', setup(), false)).rejects.toThrow("quyền quản lý toàn bộ");
    const tx = setup();
    expect(await calculate('SA_VALUE("LUONG_VP", "-1", LUONG)', tx, false)).toBe("100");
    expect(tx.payrollItem.findMany.mock.calls[0][0].where.employeeId).toBe("e1");
    await expect(calculate('SA_SUM("LUONG_VP", "0", LUONG)', setup([{ id: "now", name: "Lương 12/2026" }]))).rejects.toThrow("chính bảng lương này");
  });
  it("leaves the other payroll's keywords out of this template", () => {
    expect(validatePayrollTemplateColumns(column('SA_SUM("LUONG_VP", "-1", SALARY_TYPE_CB, (CAL_WORKDAY + 1) > 2)'))).toHaveLength(1);
    expect([...payrollSystemKeys(column('SA_SUM("LUONG_VP", "-1", SALARY_TYPE_CB, (CAL_WORKDAY + 1) > 2) + NUMBER_WORKDAY'))]).toEqual(["NUMBER_WORKDAY"]);
    for (const bad of ["SA_SUM(LUONG, \"-1\", A)", 'SA_SUM("L", "x", A)', 'SA_SUM("L", "-1", 5)', 'SA_SUM("L", , A)']) expect(() => validatePayrollTemplateColumns(column(bad))).toThrow();
  });
});

it("counts dependents registered on any day of the period", async () => {
  const count = jest.fn().mockResolvedValue(1);
  const period = { periodStart: new Date("2026-12-01"), periodEnd: new Date("2026-12-31") };
  await payrollDependents({ employeeRelative: { count } } as never, "e", period);
  expect(count.mock.calls[0][0].where).toEqual({ employeeId: "e", isDependent: true, AND: [
    { OR: [{ dependentFrom: null }, { dependentFrom: { lte: period.periodEnd } }] },
    { OR: [{ dependentTo: null }, { dependentTo: { gte: period.periodStart } }] }] });
});

async function workbook(rows: ExcelJS.CellValue[][]) {
  const book = new ExcelJS.Workbook();
  book.addWorksheet("A").addRows(rows);
  return Buffer.from(await book.xlsx.writeBuffer());
}

describe("dataset workbook", () => {
  it("keeps codes, normalizes amounts and drops lines after 1000", async () => {
    const file = await workbook([["Mã", " Lương  CB ", null, "Tỷ lệ"], ["0012", "1,000,000", "x", 0.1 + 0.2], ...Array.from({ length: 1100 }, () => ["A", 1, null, 2])]);
    const result = await readPayrollDataset(file, { firstRow: 2 });
    expect(result.columns).toEqual(["Mã", "Lương CB", "Tỷ lệ"]);
    expect(result.rows[0]).toEqual(["0012", "1000000", "0.3"]);
    expect(result.rows).toHaveLength(999);
  });
  it("rejects repeated headers and empty ranges", async () => {
    await expect(readPayrollDataset(await workbook([["A", "a"], [1, 2]]), { firstRow: 2 })).rejects.toThrow("bị trùng");
    await expect(readPayrollDataset(await workbook([["A"], [1]]), { firstRow: 5 })).rejects.toThrow("Không tìm thấy dòng");
  });
});

describe("dataset access", () => {
  const user = { sub: "u", account: { id: "a", employeeId: "e" } } as never;
  const input = { name: "Bảng lương", keyword: "bl_012025", firstRow: 2 };
  function setup({ level = "company", status = "draft", covers = true } = {}) {
    const prisma: Record<string, unknown> = {
      payrollTemplate: { count: jest.fn().mockResolvedValue(1) },
      payrollCycle: { findFirst: jest.fn().mockImplementation(({ select }) => Promise.resolve(select.status ? { status } : covers ? { id: "c" } : null)) },
      payrollCalculationRun: { count: jest.fn().mockResolvedValue(0) },
      payrollDataset: { count: jest.fn().mockResolvedValue(0), create: jest.fn().mockResolvedValue({ id: "d" }), findMany: jest.fn().mockResolvedValue([]) },
      auditLog: { create: jest.fn() }, $queryRaw: jest.fn()
    };
    prisma.$transaction = (work: (tx: unknown) => unknown) => work(prisma);
    const controller = new PayrollDatasetsController(prisma as never, { resolve: async () => ({ level }), viaEmployee: () => ({}) } as never, pii, { contextFields: () => ({}) } as never);
    return { controller, prisma: prisma as Record<string, Record<string, jest.Mock>> };
  }
  const file = async () => ({ originalname: "a.xlsx", buffer: await workbook([["Mã", "Lương"], ["NV01", 123456]]) }) as Express.Multer.File;

  it("encrypts the rows and never audits their content", async () => {
    const { controller, prisma } = setup();
    expect(await controller.importTemplate(user, "t", input, await file())).toEqual({ id: "d", keyword: "BL_012025", rows: 1 });
    expect(prisma.payrollDataset.create.mock.calls[0][0].data).toMatchObject({ templateId: "t", keyword: "BL_012025", rowsCipher: 'c:[["NV01","123456"]]' });
    expect(JSON.stringify(prisma.auditLog.create.mock.calls)).not.toContain("123456");
  });
  it("needs company scope for templates and the whole cycle for cycles", async () => {
    await expect(setup({ level: "department" }).controller.templateDatasets(user, "t")).rejects.toThrow("toàn công ty");
    await expect(setup({ level: "department" }).controller.importTemplate(user, "t", input, await file())).rejects.toThrow("toàn công ty");
    await expect(setup({ level: "department", covers: false }).controller.importCycle(user, "c", input, await file())).rejects.toThrow("toàn bộ nhân sự");
    await expect(setup({ status: "locked" }).controller.importCycle(user, "c", input, await file())).rejects.toThrow("chưa chốt");
  });
  it("only replaces a dataset of the same owner", async () => {
    const { controller, prisma } = setup();
    await expect(controller.importCycle(user, "c", { ...input, datasetId: "other" }, await file())).rejects.toThrow("Không tìm thấy dữ liệu");
    expect(prisma.payrollDataset.count).toHaveBeenCalledWith({ where: { id: "other", cycleId: "c" } });
  });
});
