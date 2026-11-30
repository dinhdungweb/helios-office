import { addDays, covers, planInsert, rowAt, type TimelineRow } from "./salary-timeline";

// Applies a plan the way the service does, to check the resulting timeline.
function insert(rows: TimelineRow[], id: string, from: string): TimelineRow[] {
  const plan = planInsert(rows, from);
  const closed = rows.map((row) => {
    const change = plan.close.find((item) => item.id === row.id);
    return change ? { ...row, effectiveTo: change.effectiveTo } : row;
  });
  return [...closed, { id, effectiveFrom: from, effectiveTo: plan.effectiveTo }];
}

const at = (rows: TimelineRow[], day: string) => rowAt(rows, day)?.id ?? null;

describe("salary timeline (PY-07)", () => {
  it("a new row closes the one before on the day before", () => {
    let rows = insert([], "a", "2026-01-01");
    rows = insert(rows, "b", "2026-07-01");
    expect(rows.find((row) => row.id === "a")?.effectiveTo).toBe("2026-06-30");
    expect([at(rows, "2025-12-31"), at(rows, "2026-01-01"), at(rows, "2026-06-30"), at(rows, "2026-07-01"), at(rows, "2030-01-01")]).toEqual([null, "a", "a", "b", "b"]);
  });

  it("a row added between two rows ends the day before the next one", () => {
    let rows = insert([], "a", "2026-01-01");
    rows = insert(rows, "c", "2026-09-01");
    rows = insert(rows, "b", "2026-05-01");
    expect(rows.find((row) => row.id === "a")?.effectiveTo).toBe("2026-04-30");
    expect(rows.find((row) => row.id === "b")?.effectiveTo).toBe("2026-08-31");
    expect(rows.find((row) => row.id === "c")?.effectiveTo).toBeNull();
    expect([at(rows, "2026-04-30"), at(rows, "2026-05-01"), at(rows, "2026-08-31"), at(rows, "2026-09-01")]).toEqual(["a", "b", "b", "c"]);
  });

  it("a row for the same day replaces the earlier one, which then never applies", () => {
    let rows = insert([], "a", "2026-03-01");
    rows = insert(rows, "fix", "2026-03-01");
    const replaced = rows.find((row) => row.id === "a")!;
    expect(replaced.effectiveTo).toBe("2026-02-28");
    expect(covers(replaced, "2026-02-28")).toBe(false);
    expect(at(rows, "2026-03-01")).toBe("fix");
    // A third correction on the same day leaves the replaced row alone.
    rows = insert(rows, "fix2", "2026-03-01");
    expect(rows.filter((row) => row.effectiveTo === "2026-02-28").map((row) => row.id).sort()).toEqual(["a", "fix"]);
    expect(at(rows, "2026-03-15")).toBe("fix2");
  });

  it("a row before every other row ends the day before the first one", () => {
    let rows = insert([], "b", "2026-06-01");
    rows = insert(rows, "a", "2026-01-01");
    expect(rows.find((row) => row.id === "a")?.effectiveTo).toBe("2026-05-31");
    expect(rows.find((row) => row.id === "b")?.effectiveTo).toBeNull();
  });

  it("counts days across month ends and leap years", () => {
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
  });
});
