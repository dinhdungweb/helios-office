import { overlappingPeriod, roleSalaryAt } from "./role-salaries";

describe("AT-54 role salary periods", () => {
  const base = { departmentId: "d1", positionId: "p1" };
  it("rejects overlapping periods of the same department and position only", () => {
    expect(overlappingPeriod([{ ...base, effectiveFrom: "2026-01-01", effectiveTo: "2026-01-31" }, { ...base, effectiveFrom: "2026-02-01", effectiveTo: null }])).toBeNull();
    expect(overlappingPeriod([{ ...base, effectiveFrom: "2026-01-01", effectiveTo: null }, { ...base, effectiveFrom: "2026-03-01", effectiveTo: null }])).not.toBeNull();
    expect(overlappingPeriod([{ ...base, effectiveFrom: "2026-01-01", effectiveTo: null }, { ...base, positionId: "p2", effectiveFrom: "2026-01-01", effectiveTo: null }])).toBeNull();
  });
  it("finds the latest row covering a day", () => {
    const rows = [{ id: "a", effectiveFrom: "2026-01-01", effectiveTo: null }, { id: "b", effectiveFrom: "2026-02-01", effectiveTo: "2026-02-28" }];
    expect(roleSalaryAt(rows, "2026-02-10")?.id).toBe("b");
    expect(roleSalaryAt(rows, "2026-03-01")?.id).toBe("a");
    expect(roleSalaryAt(rows, "2025-12-31")).toBeNull();
  });
});
