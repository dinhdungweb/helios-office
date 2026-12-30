import { ConflictException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PayrollCycleCalculationService } from "./payroll-cycle-calculation.service";

const user: AuthenticatedUser = { sub: "admin", claims: {}, roles: [], account: null };
const encode = (value: unknown) => `cipher:${JSON.stringify(value)}`;
const date = new Date("2026-12-01");
function setup() {
  const columns = [
    { key: "BASIC", label: "Lương", source: "system", value: "SALARY_TYPE_CB", aggregate: "last" },
    { key: "DAYS", label: "Công", source: "system", value: "CAL_WORKDAY", aggregate: "sum" },
    { key: "NET", label: "Thực lĩnh", source: "formula", value: "BASIC * DAYS", aggregate: "sum" }
  ];
  const prior = { from: "2026-11-01", to: "2026-11-30", systemValues: { SALARY_TYPE_CB: "2", CAL_WORKDAY: "3" }, importedValues: {} };
  const cycle = { status: "draft", pinnedTemplate: { columns, number: 1 }, calculationOutputs: { netKey: "NET", grossKey: null },
    application: { source: "attendance" }, periodStart: new Date("2026-11-01"), periodEnd: new Date("2026-11-30") };
  const tx = { $queryRaw: jest.fn(),
    payrollCalculationRun: { count: jest.fn().mockResolvedValue(0) },
    payrollCycle: { findUnique: jest.fn().mockResolvedValue(cycle), update: jest.fn() },
    payrollCycleMember: { findFirst: jest.fn().mockResolvedValue({ employeeId: "employee" }) },
    payrollItem: { findFirst: jest.fn().mockResolvedValue({ id: "item", updatedAt: date,
      calculationCipher: encode({ inputs: [prior], segments: [], totals: {} }), importedDataCipher: null }),
      update: jest.fn().mockResolvedValue({ id: "item" }), create: jest.fn().mockResolvedValue({ id: "new" }) },
    auditLog: { create: jest.fn() }
  };
  const prisma = { $transaction: jest.fn(async work => work(tx)) };
  const sources = { refreshSource: jest.fn(), prepare: jest.fn().mockResolvedValue({ inputs: [{ ...prior, systemValues: { SALARY_TYPE_CB: "100", CAL_WORKDAY: "8" } }],
    sources: [{ month: "2026-11", lockedAt: date.toISOString() }], salarySegments: [{ from: prior.from, to: prior.to, profileId: "profile" }] }) };
  const pii = { encrypt: (value: string) => `cipher:${value}`, decrypt: (value: string) => value.slice(7) };
  const service = new PayrollCycleCalculationService(prisma as never, { resolve: jest.fn(), viaEmployee: () => ({}) } as never,
    pii as never, { contextFields: () => ({}) } as never, sources as never);
  return { service, tx, sources, cycle };
}

it("refreshes attendance and salary sources instead of replaying obsolete system values", async () => {
  const { service, tx, sources } = setup();
  await service.calculate(user, "cycle", { employeeId: "employee", expectedRevision: date.toISOString() });
  expect(sources.prepare).toHaveBeenCalledWith(tx, user, "cycle", { employeeId: "employee", importedValues: {} }, true, true);
  expect(sources.refreshSource).toHaveBeenCalledWith(user, "cycle", ["employee"]);
  const data = tx.payrollItem.update.mock.calls[0][0].data;
  expect(JSON.parse(data.amountsCipher.slice(7))).toEqual({ gross: null, net: "800" });
  expect(data.netAmount).toBeNull(); expect(data.grossAmount).toBeNull();
  const audit = tx.auditLog.create.mock.calls[0][0].data.afterValue;
  expect(audit.source).toBe("attendance"); expect(JSON.stringify(audit)).not.toContain('"800"');
});

it("creates the pending employee using the already established output column", async () => {
  const { service, tx } = setup(); tx.payrollItem.findFirst.mockResolvedValue(null);
  await service.calculate(user, "cycle", { employeeId: "employee" });
  expect(tx.payrollItem.create).toHaveBeenCalled();
  expect(JSON.parse(tx.payrollItem.create.mock.calls[0][0].data.amountsCipher.slice(7)).net).toBe("800");
});

it("preserves saved manual inputs for a manually sourced cycle", async () => {
  const { service, tx, cycle, sources } = setup(); cycle.application.source = "manual";
  await service.calculate(user, "cycle", { employeeId: "employee", expectedRevision: date.toISOString() });
  expect(sources.prepare).not.toHaveBeenCalled();
  expect(JSON.parse(tx.payrollItem.update.mock.calls[0][0].data.amountsCipher.slice(7)).net).toBe("6");
});

function withImport() {
  const parts = setup();
  parts.cycle.application.source = "manual";
  parts.cycle.pinnedTemplate.columns = [
    { key: "LUONG", label: "Lương", source: "import", aggregate: "last" },
    { key: "THUONG", label: "Thưởng", source: "import", aggregate: "last" },
    { key: "FIXED", label: "Cố định", source: "formula", value: "100", aggregate: "last" },
    { key: "NET", label: "Thực lĩnh", source: "formula", value: "LUONG * 2 + 100", aggregate: "last" }
  ] as never;
  const saved = (call: jest.Mock) => JSON.parse(call.mock.calls.at(-1)[0].data.calculationCipher.slice(7));
  return { ...parts, saved };
}

it("calculates an employee nobody entered numbers for, listing the formulas that miss them", async () => {
  const { service, tx, saved } = withImport(); tx.payrollItem.findFirst.mockResolvedValue(null);
  await service.calculate(user, "cycle", { employeeId: "employee" });
  expect(saved(tx.payrollItem.create)).toMatchObject({ inputs: [{ importedValues: {} }],
    totals: { LUONG: "0", THUONG: "0", FIXED: "100", NET: "0" }, problems: [{ key: "NET", message: "Chưa nhập dữ liệu LUONG." }] });
  expect(tx.auditLog.create.mock.calls[0][0].data.afterValue.failedColumns).toEqual(["NET"]);
});

it("clears the problem when the missing number is entered, even if another one is still empty", async () => {
  const { service, tx, saved } = withImport();
  await service.calculate(user, "cycle", { employeeId: "employee", netKey: "NET", save: true, expectedRevision: date.toISOString(),
    segments: [{ systemValues: {}, importedValues: { LUONG: "5" } }] });
  expect(saved(tx.payrollItem.update).totals).toEqual({ LUONG: "5", THUONG: "0", FIXED: "100", NET: "110" });
  expect(saved(tx.payrollItem.update).problems).toBeUndefined();
});

it("still asks for every number when they are first typed in or tried out", async () => {
  const { service, tx } = withImport();
  const input = { employeeId: "employee", netKey: "NET", segments: [{ systemValues: {}, importedValues: { LUONG: "5" } }] };
  await expect(service.calculate(user, "cycle", { ...input, save: false })).rejects.toThrow("THUONG");
  tx.payrollItem.findFirst.mockResolvedValue(null);
  await expect(service.calculate(user, "cycle", { ...input, save: true })).rejects.toThrow("THUONG");
});

it("does not replace the old result when the source is missing or reopened", async () => {
  const { service, tx, sources } = setup(); sources.prepare.mockRejectedValue(new ConflictException("Bảng công đã chốt còn thiếu ngày"));
  await expect(service.calculate(user, "cycle", { employeeId: "employee", expectedRevision: date.toISOString() })).rejects.toThrow("còn thiếu ngày");
  expect(tx.payrollItem.update).not.toHaveBeenCalled(); expect(tx.auditLog.create).not.toHaveBeenCalled();
});

it("rejects a concurrent row edit before reading fresh sources", async () => {
  const { service, tx, sources } = setup();
  await expect(service.calculate(user, "cycle", { employeeId: "employee", expectedRevision: "2026-11-01T00:00:00.000Z" })).rejects.toThrow("vừa thay đổi");
  expect(sources.prepare).not.toHaveBeenCalled(); expect(tx.payrollItem.update).not.toHaveBeenCalled();
});

it("blocks interactive writes while a background run owns the cycle", async () => {
  const { service, tx } = setup(); tx.payrollCalculationRun.count.mockResolvedValue(1);
  await expect(service.calculate(user, "cycle", { employeeId: "employee", expectedRevision: date.toISOString() })).rejects.toThrow("đang tính toán");
  expect(tx.payrollItem.update).not.toHaveBeenCalled();
});
