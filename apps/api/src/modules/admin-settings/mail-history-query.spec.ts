import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { historySearch } from "./mail-history-query";

describe("ST-08 email delivery search", () => {
  const now = new Date("2026-12-27T17:03Z");
  const query = (field: string, op: string, value = "") =>
    historySearch(JSON.stringify({ groups: [[{ field, op, value }]] }), now).where;
  const period = (gte: string, lt: string) => ({
    AND: [{ OR: [{ AND: [{ createdAt: { gte: new Date(gte), lt: new Date(lt) } }] }] }],
  });
  it("bounds the clicked minute in Vietnam, independent of server timezone", () => {
    expect(query("date", "minute", "2026-12-28T00:03")).toEqual(period("2026-12-27T17:03Z", "2026-12-27T17:04Z"));
    expect(query("date", "week0")).toEqual(period("2026-12-27T17:00Z", "2027-01-03T17:00Z"));
    expect(query("today", "today")).toEqual(period("2026-12-27T17:00Z", "2026-12-28T17:00Z"));
    expect(query("date", "range", "2026-12-27/2026-12-28")).toEqual(period("2026-12-26T17:00Z", "2026-12-28T17:00Z"));
  });
  it("retains legacy senders when excluding personal accounts", () => {
    const fallback = { afterValue: { path: ["accountType"], equals: Prisma.AnyNull } };
    expect(query("type", "not", "Cá nhân")).toEqual({
      AND: [{ OR: [{ AND: [{ OR: [{ NOT: expect.any(Object) }, fallback] }] }] }],
    });
  });
  it.each([
    ["date", "range", "2026-01-01"],
    ["date", "range", "2026-12-28/2026-12-27"],
    ["date", "eq", "2026-02-29"],
    ["count", "eq", "-1"],
    ["status", "eq", "unknown"],
    ["type", "eq", "Gmail"],
    ["by", "any", "a"],
    ["queueId", "eq", "test"],
  ])("rejects invalid %s %s %s", (field, op, value) => {
    expect(() => query(field, op, value)).toThrow(BadRequestException);
  });
  it("rejects unsupported order fields and excessive or malformed conditions", () => {
    for (const raw of ["{", "[]", JSON.stringify({ sort: "id" }), JSON.stringify({ groups: Array(9).fill([]) })])
      expect(() => historySearch(raw)).toThrow(BadRequestException);
  });
});
