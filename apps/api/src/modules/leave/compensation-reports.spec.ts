import { compensationTotals, reportSpan } from "./compensation-reports";
import { compensationMovements } from "../attendance/attendance-template-compensation";
import { holidayApplies, holidayFor } from "../shifts/holiday-scope";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { HolidayBatchDto } from "../shifts/holiday-batch.dto";

describe("LV-41 · Ngày nghỉ", () => {
  it("keeps old calendar rows global and intersects selectors without matching an empty employee", () => {
    const day = { departmentIds: ["a", "b"], positionIds: ["p"], jobTitleIds: ["j"] };
    expect(holidayApplies({})).toBe(true);
    expect(holidayApplies({ departmentIds: [] })).toBe(true);
    expect(holidayFor(day)).toBeUndefined();
    expect(holidayFor(day, { departmentId: "a", positionId: "p", jobTitleId: "j" })).toBe(day);
    expect(holidayFor(day, { departmentId: "b", positionId: "p", jobTitleId: "j" })).toBe(day);
    expect(holidayApplies(day, { departmentId: "a", positionId: "p", jobTitleId: null })).toBe(false);
    expect(holidayApplies(day, { departmentId: "a", positionId: "other", jobTitleId: "j" })).toBe(false);
    expect(holidayApplies(day, { departmentId: "c", positionId: "p", jobTitleId: "j" })).toBe(false);
  });
  it("rejects duplicate targets and empty batches", async () => {
    const options = { whitelist: true, forbidNonWhitelisted: true };
    const row = { date: "2026-10-01", name: "QA", positionIds: ["a"], repeatUntil: 2029 };
    expect(await validate(plainToInstance(HolidayBatchDto, { rows: [row] }), options)).toHaveLength(0);
    expect(await validate(plainToInstance(HolidayBatchDto, { rows: [] }), options)).toHaveLength(1);
    expect(
      await validate(plainToInstance(HolidayBatchDto, { rows: [{ ...row, positionIds: ["a", "a"] }] }), options),
    ).toHaveLength(1);
  });
  it("keeps leap days and year transitions in their reporting period", () => {
    expect(reportSpan(2028, 2)).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(reportSpan(2026)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });
  it("counts exact hours, signed usage and expiry, separating an imported opening from additional hours", () => {
    const entry = {
      field: "adjusted",
      amount: 0.16,
      requestId: null,
      createdAt: new Date("2026-12-15"),
      effectiveDate: new Date("2026-12-01"),
    };
    const rows = compensationMovements(
      2026,
      [
        { ...entry, kind: "compensation_manual", compensatoryMinutes: 210, effectiveDate: new Date("2026-11-05") },
        { ...entry, kind: "compensation_opening", compensatoryMinutes: -60 },
        { ...entry, kind: "compensation_import", compensatoryMinutes: 75 },
        { ...entry, field: "used", kind: "compensation_manual", compensatoryMinutes: 45 },
        { ...entry, field: "expired", amount: 0.25 },
        { ...entry, field: "pending", amount: 1 },
      ],
      new Map(),
      480,
      "Asia/Ho_Chi_Minh",
    );
    expect(compensationTotals(rows, 2026, 12, "2026-12-18")).toMatchObject({
      opening: 2.5,
      added: 1.25,
      used: 0.75,
      expired: 2,
      actual: 1,
    });
    expect(compensationTotals(rows, 2026, 11, "2026-12-18")).toMatchObject({
      opening: 0,
      added: 3.5,
      used: 0,
      expired: 0,
      actual: 3.5,
    });
  });
});

it("does not recalculate the years between two leap-day holidays", async () => {
  const { HolidaysService } = await import("../shifts/holidays.service");
  const changed = jest.fn();
  const tx = {
    holiday: {
      createManyAndReturn: async ({ data }: { data: Array<{ date: Date }> }) =>
        data.map((day, i) => ({ ...day, id: String(i) })),
    },
    auditLog: { createMany: jest.fn() },
  };
  const db = { $transaction: async (fn: (db: typeof tx) => Promise<unknown>) => fn(tx) };
  const service = new HolidaysService(
    db as never,
    { contextFields: () => ({}) } as never,
    { holidaysChanged: changed } as never,
    {} as never,
  );
  await service.createBatch({ rows: [{ name: "Nghỉ lễ", date: "2028-02-29", repeatUntil: 2032 }] }, "actor");
  expect(changed.mock.calls).toEqual([
    [["2028-02-29"], "actor"],
    [["2032-02-29"], "actor"],
  ]);
  expect(tx.auditLog.createMany.mock.calls[0][0].data).toHaveLength(2);
});
