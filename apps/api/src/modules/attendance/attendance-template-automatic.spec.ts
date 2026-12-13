import { fullyAutomaticPeople, templateAutomaticRules } from "./attendance-template-automatic";

const day = (n: number) => new Date(Date.UTC(2026, 11, n));
const rule = (employeeId: string, start: number | null, end: number | null) => ({
  employeeId, startDate: start === null ? null : day(start), endDate: end === null ? null : day(end)
});

it("matches Trial 560 for full, fragmented and isolated dates regardless of input order", () => {
  const rules = [
    rule("13156",1,31), rule("13155",4,4), rule("13155",13,13),
    rule("13154",31,31), rule("13154",1,1)
  ];
  const covered = () => fullyAutomaticPeople(rules,"2026-12-01","2026-12-31");
  expect(covered()).toEqual(new Set(["13156"]));
  rules.push(rule("13154",2,29));
  expect(covered()).toEqual(new Set(["13156"]));
  rules.push(rule("13154",30,30));
  expect(covered()).toEqual(new Set(["13156","13154"]));
});

it("handles open bounds, nested intervals and cross-month periods independently per person", () => {
  const rules = [
    rule("all",null,null), rule("left",null,12), rule("right",13,null),
    rule("two",null,15), rule("two",3,5), rule("two",16,null)
  ];
  expect(fullyAutomaticPeople(rules,"2026-11-26","2026-12-25")).toEqual(new Set(["all","two"]));
});

it("requests overlapping intervals for the current page only", async () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const db = { automaticAttendanceRule: { findMany } } as never;
  await templateAutomaticRules(db, [], "2026-12-01","2026-12-31");
  expect(findMany).not.toHaveBeenCalled();
  await templateAutomaticRules(db, ["one"], "2026-12-01","2026-12-31");
  expect(findMany.mock.calls[0][0].where).toEqual({ employeeId: { in: ["one"] }, AND: [
    { OR: [{ startDate: null }, { startDate: { lte: day(31) } }] },
    { OR: [{ endDate: null }, { endDate: { gte: day(1) } }] }
  ] });
});
