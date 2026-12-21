import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { conditionTest, planWidget, WidgetQuery, InsuranceEntry, type MetricRow } from "./contract-statistics";
import { ContractsService } from "./contracts.service";
import type { AuthenticatedUser } from "../auth/auth.types";

const today = "2026-12-21";
const records: MetricRow[] = [
  {
    employeeId: "1",
    mine: true,
    values: { signed: "2026-12-01", code: "QA 1", status: "Đang hiệu lực", end: "2027-02-04", hours: "0", type: "Thử việc" }
  },
  {
    employeeId: "1",
    mine: false,
    values: { signed: "2026-11-30", code: "QA 2", status: "Đang hiệu lực", end: "2027-01-01", hours: "8", type: "Thử việc" }
  },
  { employeeId: "2", mine: true, values: { signed: "2026-12-31", code: "AB", status: "Đã thanh lý", hours: "40", type: "Khác" } }
];
const rule = (field: string, op: string, value = "") => ({ field, op, value });
describe("CT-02 scoped statistics", () => {
  it("defaults to the current month, counts people once on expiry, groups active contracts", () => {
    expect(planWidget({ id: "signed" }, today).calculate(records)).toBe(2);
    expect(planWidget({ id: "expiring" }, today).calculate(records)).toBe(1);
    expect(planWidget({ id: "types" }, today).calculate(records)).toEqual({ "Thử việc": 2 });
  });
  it("applies conditions inside a group with AND, groups with OR and never widens the creator filter", () => {
    const groups = [
      { rules: [rule("code", "contains", "qa"), rule("signed", "month")] },
      { rules: [rule("signed", "lastMonth")] },
      { rules: [rule("code", "eq", "QA 1")] }
    ];
    expect(planWidget({ id: "signed#1", groups }, today).calculate(records)).toBe(2);
    expect(planWidget({ id: "signed#2", groups, mine: true }, today).calculate(records)).toBe(1);
    expect(planWidget({ id: "signed", groups: [] }, today).calculate(records)).toBe(3);
    expect(planWidget({ id: "signed", groups: [], mode: "average", column: "hours" }, today).calculate(records)).toBe(16);
  });
  it("compares real dates, inclusive ranges and Monday boundaries across months and years", () => {
    const test = (op: string, day: string, s = "") => conditionTest("contract", rule("signed", op, s), today)(day);
    expect(test("between", "2026-10-02", "2026-10-01,2026-10-02")).toBe(true);
    expect(test("week", "2026-12-20")).toBe(false);
    expect(test("week", "2026-12-27")).toBe(true);
    expect(test("nextMonth", "2027-01-01")).toBe(true);
    expect(test("afterToday", "")).toBe(false);
    expect(() => test("between", "2026-10-02", "2026-02-29,2026-10-02")).toThrow(BadRequestException);
  });
  it("rejects unknown fields, malformed DTOs, calendar errors and attempts to count salary", () => {
    for (const field of ["insuranceSalary", "salary", "__proto__", "profileData", "effective"])
      expect(() => conditionTest("contract", rule(field, "contains", "1"), today)).toThrow(BadRequestException);
    expect(() => planWidget({ id: "constructor" }, today)).toThrow(BadRequestException);
    expect(() => planWidget({ id: "types", source: "staff" }, today)).toThrow(BadRequestException);
    expect(validateSync(plainToInstance(WidgetQuery, { widgets: [{ id: "total", groups: [{ rules: [] }] }] }))).not.toHaveLength(0);
    expect(
      validateSync(plainToInstance(InsuranceEntry, { employeeId: "e", effectiveDate: "2026-02-30", kind: "increase" }))
    ).not.toHaveLength(0);
  });
  it("uses only explicit insurance movements, even for employees with a signed contract", () => {
    const data = [
      ...records,
      ...["Tăng", "Giảm", "Tăng"].map((direction, i) => ({
        employeeId: "1",
        mine: true,
        values: { direction, effective: i === 2 ? "2026-11-30" : today }
      }))
    ];
    expect(planWidget({ id: "insuranceUp" }, today).calculate(data)).toBe(1);
    expect(planWidget({ id: "insuranceDown" }, today).calculate(data)).toBe(1);
  });
});
const user = { account: { id: "account", adminRole: "user", employeeId: "employee" } } as AuthenticatedUser;
function scoped(keys: string[]) {
  const db = {
    salaryComponent: { findMany: jest.fn().mockResolvedValue([]) },
    insuranceMovement: { findMany: jest.fn().mockResolvedValue([]) },
    employee: { findMany: jest.fn().mockResolvedValue([]) },
    request: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: "r",
          round: 2,
          code: "C",
          payload: {},
          steps: [
            { round: 1, status: "approved" },
            { round: 2, status: "active", name: "QA", assignees: [{ employee: { fullName: "A" } }] }
          ]
        }
      ])
    }
  };
  const scope = {
    grantsFor: async (_: string, list: string[]) => keys.filter((k) => list.includes(k)),
    resolve: async (_: unknown, list: string[]) =>
      list.includes("permission.hrm-contracts.view") ? { departmentId: "d" } : { id: "e" },
    employeeWhere: (s: unknown) => s
  };
  return { service: new ContractsService(db as never, scope as never, {} as never, {} as never, {} as never), db };
}
describe("CT-16/19 permissions and steps", () => {
  it("does not disclose even an insurance count to a contract-only viewer", async () => {
    const { service, db } = scoped(["permission.hrm-contracts.view"]);
    expect(
      await service.directoryStatistics(user, { widgets: [{ id: "insuranceDown" }, { id: "signed", source: "insurance" }] })
    ).toEqual({});
    expect(db.insuranceMovement.findMany).not.toHaveBeenCalled();
    await expect(service.insuranceRegister(user)).rejects.toThrow(ForbiddenException);
    await expect(service.changeInsurance(user, "foreign")).rejects.toThrow(ForbiddenException);
  });
  it("intersects contract and personnel scope for insurance counts and searches", async () => {
    const { service, db } = scoped(["employees.department.manage"]);
    expect(await service.directoryStatistics(user, { widgets: [{ id: "insuranceUp" }] })).toEqual({ insuranceUp: 0 });
    await service.insuranceRegister(user, "QA");
    for (const [args] of db.insuranceMovement.findMany.mock.calls)
      expect(args.where.employee.AND).toEqual([{ departmentId: "d" }, { id: "e" }]);
  });
  it("does not carry approval from a prior round into the pending status", async () => {
    const { service, db } = scoped(["permission.hrm-contracts.view"]);
    expect((await service.directoryOptions(user)).pending[0]).toMatchObject({
      approvalStatus: "Chờ duyệt",
      step: "QA",
      approvers: ["A"]
    });
    const rows = await db.request.findMany();
    rows[0].steps[0].round = 2;
    expect((await service.directoryOptions(user)).pending[0].approvalStatus).toBe("Đang duyệt");
  });
});

describe("CT-02 menu and calculations", () => {
  const rows: MetricRow[] = records.map((row, i) => ({
    ...row,
    values: { ...row.values, signerId: i === 2 ? "2" : "1", files: String(i) }
  }));
  it("combines a menu filter with each group and counts unique identities", () => {
    expect(planWidget({ id: "signed", mode: "distinct", column: "signer", groups: [] }, today).calculate(rows)).toBe(2);
    expect(
      planWidget(
        { id: "signed", mode: "distinct", column: "signer", groups: [], menu: [rule("code", "contains", "qa")] },
        today
      ).calculate(rows)
    ).toBe(1);
    expect(planWidget({ id: "signed", menu: [rule("code", "eq", "QA 2")] }, today).calculate(rows)).toBe(0);
    expect(planWidget({ id: "signed", menu: [rule("code", "eq", "QA 1")] }, today).calculate(rows)).toBe(1);
  });
  it.each([
    ["sum", 3],
    ["average", 1],
    ["min", 0],
    ["max", 2]
  ])("calculates %s including contracts with zero attachments", (mode, expected) => {
    expect(planWidget({ id: "signed", mode: String(mode), groups: [], column: "files" }, today).calculate(rows)).toBe(expected);
  });
  it("rejects malformed nested arrays and menu fields outside the source", () => {
    expect(validateSync(plainToInstance(WidgetQuery, { widgets: [[{ id: "signed" }]] }))).not.toHaveLength(0);
    expect(() => planWidget({ id: "signed", menu: [rule("profileData", "eq", "x")] }, today)).toThrow();
  });
});
