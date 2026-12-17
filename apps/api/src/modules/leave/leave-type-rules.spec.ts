import type { LeaveType } from "@prisma/client";
import { assertLeaveDocument, assertLeaveTypeRules } from "./leave-type-rules";

const type = (rules: object) => ({
  code: "other", name: "Nghỉ khác", requiresDocument: false, minDaysBefore: null, maxDaysWeek: null, maxDaysMonth: null, maxDaysQuarter: null, maxDaysYear: null,
  departmentIds: [], positionIds: [], accountIds: [], requireAnnualUsed: false, annualUsedThreshold: null, ...rules
}) as unknown as LeaveType;
const days = (...dates: string[]) => dates.map((date) => ({ date, minutes: 480, units: 1 }));

function setup({ taken = [] as string[], left = 0 as number | null, sentAt = null as string | null, files = 0 } = {}) {
  const tx = {
    $executeRaw: jest.fn(),
    employee: { findUnique: jest.fn().mockResolvedValue({ departmentId: "d1", positionId: "p1", userAccountId: "a1" }) },
    approvalAction: { findFirst: jest.fn().mockResolvedValue(sentAt ? { createdAt: new Date(sentAt) } : null) },
    request: { findMany: jest.fn().mockResolvedValue(taken.length ? [{ payload: { days: days(...taken) } }] : []) },
    storedFile: { count: jest.fn().mockResolvedValue(files) }
  };
  const balances = { annualLeft: jest.fn().mockResolvedValue(left) };
  const check = (rules: object, dates: string[], requestId?: string) =>
    assertLeaveTypeRules(tx as never, type(rules), { employeeId: "e1", days: days(...dates), firstDate: dates[0], requestId }, balances);
  return { tx, balances, check };
}

describe("LV-37 rules on a leave request", () => {
  // 01:00 on 17/12 in Vietnam, still 16/12 in UTC.
  beforeEach(() => jest.useFakeTimers({ now: new Date("2026-12-16T18:00:00Z") }));
  afterEach(() => jest.useRealTimers());

  it("asks nothing more of a type without rules", async () => {
    const { tx, balances, check } = setup({ left: 5 });
    await check({}, ["2026-12-01"]);
    expect(tx.request.findMany).not.toHaveBeenCalled();
    expect(balances.annualLeft).not.toHaveBeenCalled();
  });

  it("applies to the chosen department and position, and always to listed people", async () => {
    const { check } = setup();
    await check({ departmentIds: ["d1"], positionIds: ["p1"] }, ["2026-12-20"]);
    await check({ departmentIds: ["d2"], accountIds: ["a1"] }, ["2026-12-20"]);
    await expect(check({ departmentIds: ["d1"], positionIds: ["p2"] }, ["2026-12-20"])).rejects.toThrow("không áp dụng");
  });

  it("counts the days before the leave on the Vietnamese calendar", async () => {
    const { check } = setup();
    await check({ minDaysBefore: 2 }, ["2026-12-19"]);
    await expect(check({ minDaysBefore: 2 }, ["2026-12-18"])).rejects.toThrow("ít nhất 2 ngày");
  });

  it("keeps the first send date when a returned request is sent again", async () => {
    await setup({ sentAt: "2026-12-10T03:00:00Z" }).check({ minDaysBefore: 5 }, ["2026-12-18"], "r1");
  });

  it.each([
    ["week", { maxDaysWeek: 2 }, ["2026-12-14"], ["2026-12-15", "2026-12-16"], "2 ngày/tuần"],
    ["month", { maxDaysMonth: 2 }, ["2026-12-01"], ["2026-12-30", "2026-12-31"], "2 ngày/tháng"],
    ["quarter", { maxDaysQuarter: 2 }, ["2026-10-01"], ["2026-12-30", "2026-12-31"], "2 ngày/quý"],
    ["year", { maxDaysYear: 2 }, ["2026-01-05"], ["2026-12-30", "2026-12-31"], "2 ngày/năm"]
  ])("adds earlier requests in the same %s", async (_period, rules, taken, dates, message) => {
    await expect(setup({ taken }).check(rules, dates)).rejects.toThrow(`tối đa ${message}: đã dùng 1 ngày, đơn cần 2 ngày`);
    await setup().check(rules, dates);
  });

  it("splits a request across two periods and needs every limit to hold", async () => {
    const { tx, check } = setup();
    const newYear = ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-04"];
    await check({ maxDaysMonth: 2, maxDaysYear: 2 }, newYear, "r1");
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.request.findMany.mock.calls[0][0].where).toMatchObject({
      subType: "other", id: { not: "r1" }, fromDate: { lt: new Date("2028-01-01T00:00:00Z") }, toDate: { gte: new Date("2026-01-01T00:00:00Z") }
    });
    await expect(check({ maxDaysMonth: 2, maxDaysWeek: 2 }, newYear)).rejects.toThrow("ngày/tuần: đã dùng 0 ngày, đơn cần 3 ngày");
  });

  it.each<[number | null, number | null, boolean]>([
    [0, null, true], [0.5, null, false], [0.5, 0, false], [0.5, 1, true], [1, 1, false], [-1, null, true], [null, null, true]
  ])("with %s days of annual leave left and a threshold of %s, allowed is %s", async (left, annualUsedThreshold, allowed) => {
    const result = setup({ left }).check({ requireAnnualUsed: true, annualUsedThreshold }, ["2026-12-20"]);
    if (allowed) await expect(result).resolves.toBeUndefined();
    else await expect(result).rejects.toThrow(`Còn ${left} ngày phép năm 2026`);
  });

  it("needs a file only when the type asks for one", async () => {
    const missing = setup().tx;
    await assertLeaveDocument(missing as never, type({}), "r1");
    await expect(assertLeaveDocument(missing as never, type({ requiresDocument: true }), "r1")).rejects.toThrow("bắt buộc đính kèm file");
    await assertLeaveDocument(setup({ files: 1 }).tx as never, type({ requiresDocument: true }), "r1");
  });
});
