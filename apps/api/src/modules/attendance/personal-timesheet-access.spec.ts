import { ForbiddenException } from "@nestjs/common";
import { assertPersonalMonthsViewable, monthsBetween, personalMonthViewable } from "./personal-timesheet-access";

describe("AT-46 personal timesheet view limit", () => {
  it("lists every month a date range touches", () => {
    expect(monthsBetween("2026-11-20", "2027-01-05")).toEqual(["2026-11", "2026-12", "2027-01"]);
  });

  it("Tất cả (0) allows any month, locked or not", () => {
    expect(personalMonthViewable("2026-12", "2026-12", 0, false)).toBe(true);
  });

  it("N months allows only locked months among the N before the current one", () => {
    expect(personalMonthViewable("2026-11", "2026-12", 2, true)).toBe(true);
    expect(personalMonthViewable("2026-10", "2026-12", 2, true)).toBe(true);
    expect(personalMonthViewable("2026-09", "2026-12", 2, true)).toBe(false);
    expect(personalMonthViewable("2026-11", "2026-12", 2, false)).toBe(false);
    expect(personalMonthViewable("2026-12", "2026-12", 2, true)).toBe(false);
    expect(personalMonthViewable("2026-12", "2027-01", 1, true)).toBe(true);
  });

  it("rejects a month that is not viewable and skips the lookup when unlimited", async () => {
    const prisma = { attendancePeriod: { findMany: jest.fn().mockResolvedValue([{ month: "2026-11", status: "locked" }]) } };
    await expect(assertPersonalMonthsViewable(prisma as never, 2, ["2026-11"], "2026-12")).resolves.toBeUndefined();
    await expect(assertPersonalMonthsViewable(prisma as never, 2, ["2026-12"], "2026-12")).rejects.toBeInstanceOf(ForbiddenException);
    prisma.attendancePeriod.findMany.mockClear();
    await assertPersonalMonthsViewable(prisma as never, 0, ["2026-12"], "2026-12");
    expect(prisma.attendancePeriod.findMany).not.toHaveBeenCalled();
  });
});
