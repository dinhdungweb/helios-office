import { mailHistoryTab } from "./mail-history-tabs";
describe("ST-08 personal mail history tabs", () => {
  const id = "tab-a";
  it("combines base, AND and OR at the Vietnam day boundary", () => {
    const groups = [
      [
        { field: "date", value: "today" },
        { field: "by", value: "QA" },
      ],
      [{ field: "status", value: "sent" }],
    ];
    expect(mailHistoryTab([{ id, base: "failed", groups }], id, new Date("2026-12-25T17:00:00Z"))).toEqual({
      AND: [
        { action: "mail.failed" },
        {
          OR: [
            {
              AND: [
                { createdAt: { gte: new Date("2026-12-25T17:00Z"), lt: new Date("2026-12-26T17:00Z") } },
                { afterValue: { path: ["by"], equals: "QA", mode: "insensitive" } },
              ],
            },
            { AND: [{ action: "mail.sent" }] },
          ],
        },
      ],
    });
  });
  it("never queries arbitrary JSON paths or widens stale tabs", () => {
    expect(mailHistoryTab([], id)).toEqual({ id: { in: [] } });
    expect(mailHistoryTab([{ id, groups: [[{ field: "queueId", value: "a" }]] }], id)).toEqual({
      AND: [{ OR: [{ AND: [{ id: { in: [] } }] }] }],
    });
    expect(mailHistoryTab([{ id, groups: Array(9).fill([]) }], id)).toEqual({ id: { in: [] } });
  });
});

it("combines multiple selected providers within a single history condition", () => {
  const tab = { id: "tab-b", groups: [[{ field: "provider", value: "Gmail\nOutlook" }]] };
  const expected = ["Gmail", "Outlook"].map((equals) => ({
    afterValue: { path: ["provider"], equals, mode: "insensitive" },
  }));
  expect(mailHistoryTab([tab], tab.id)).toEqual({ AND: [{ OR: [{ AND: [{ OR: expected }] }] }] });
});
