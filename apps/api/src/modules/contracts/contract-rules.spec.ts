import { displayStatus, effectiveEnd, nextAppendixCode, nextContractCode, overlapping, suggestEndDate } from "./contract-rules";

const contract = (id: string, startDate: string, endDate: string | null, status = "active", terminatedAt: string | null = null) => ({ id, startDate, endDate, status, terminatedAt });

describe("contract rules (CT-02 → CT-08)", () => {
  it("suggests the end date from the type's months", () => {
    expect(suggestEndDate("2026-01-01", 12)).toBe("2026-12-31");
    expect(suggestEndDate("2026-03-15", 2)).toBe("2026-05-14");
    expect(suggestEndDate("2026-11-30", 2)).toBe("2027-01-29");
    // 31/12 + 2 months: 28/02 (no 31/02); leap year gives 29/02.
    expect(suggestEndDate("2026-12-31", 2)).toBe("2027-02-28");
    expect(suggestEndDate("2027-12-31", 2)).toBe("2028-02-29");
    expect(suggestEndDate("2026-01-01", null)).toBeNull();
  });

  it("shows the status from the dates", () => {
    const today = "2026-11-30";
    expect(displayStatus(contract("a", "2026-12-01", null), today)).toBe("not_started");
    expect(displayStatus(contract("a", "2026-11-30", "2026-11-30"), today)).toBe("active");
    expect(displayStatus(contract("a", "2025-01-01", "2026-11-29"), today)).toBe("expired");
    expect(displayStatus(contract("a", "2025-01-01", null, "terminated", "2026-12-15"), today)).toBe("terminated");
    expect(displayStatus(contract("a", "2025-01-01", "2026-05-31", "superseded"), today)).toBe("superseded");
  });

  it("a termination ends the contract on its date", () => {
    expect(effectiveEnd(contract("a", "2025-01-01", "2027-12-31", "terminated", "2026-06-30"))).toBe("2026-06-30");
    expect(effectiveEnd(contract("a", "2025-01-01", null))).toBeNull();
  });

  it("finds overlapping active contracts, edge days included", () => {
    const existing = [
      contract("open", "2026-01-01", null),
      contract("old", "2024-01-01", "2024-12-31"),
      contract("ended", "2025-01-01", "2025-12-31", "terminated", "2025-06-30"),
      contract("replaced", "2023-01-01", "2023-12-31", "superseded")
    ];
    expect(overlapping(existing, { start: "2025-07-01", end: "2025-12-31" }).map((item) => item.id)).toEqual([]);
    expect(overlapping(existing, { start: "2025-06-30", end: "2025-06-30" }).map((item) => item.id)).toEqual([]);
    expect(overlapping(existing, { start: "2024-12-31", end: "2025-01-15" }).map((item) => item.id)).toEqual(["old"]);
    expect(overlapping(existing, { start: "2025-12-01", end: "2026-01-01" }).map((item) => item.id)).toEqual(["open"]);
    expect(overlapping(existing, { start: "2027-01-01", end: null }, "open")).toEqual([]);
  });

  it("numbers contracts per year and appendices per contract", () => {
    expect(nextContractCode(2026, ["HĐ-2026-0001", "HĐ-2026-0009", "HĐ-2025-0050", "X-1", null])).toBe("HĐ-2026-0010");
    expect(nextContractCode(2027, [])).toBe("HĐ-2027-0001");
    expect(nextAppendixCode("HĐ-2026-0010", 0)).toBe("HĐ-2026-0010_PL01");
  });
});
