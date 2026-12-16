import { BadRequestException } from "@nestjs/common";
import { matchesReport, parseReportFilter } from "../leave/leave-report-filter";
import { workTimeReport, departmentHoursReport } from "./attendance-reports";
import { automaticSearchWhere } from "./automatic-search";
import { matchesDeviceFilter, parseDeviceFilter } from "./device-filter";

const today = "2026-12-16";
const offsetFrom = (relativeTo: string, offset: string, sign = "+") => ({
  field: "today",
  relativeTo,
  sign,
  offset,
  op: "eq",
});
describe("AT-32/34/38 – ngày hiện tại trên Trial", () => {
  it("uses local timestamps and preserves date-only sync dates", () => {
    const match = (relativeTo: string, offset: string) =>
      matchesDeviceFilter(
        {
          lastSyncAt: new Date("2026-12-15T17:00:00Z"),
          syncFromDate: new Date("2026-12-15"),
        },
        parseDeviceFilter(JSON.stringify([[offsetFrom(relativeTo, offset)]])),
        [],
        today,
      );
    expect(match("lastSyncAt", "0")).toBe(true);
    expect(match("syncFromDate", "1")).toBe(true);
    expect(match("syncFromDate", "2")).toBe(false);
    expect(match("createdAt", "0")).toBe(false);
  });
  it("intersects employee and both monthly boundaries", () => {
    const match = (offset: string, id: string) =>
      matchesReport(
        {
          employeeId: "qa",
          periodStart: "2026-12-01",
          periodEnd: "2026-12-31",
        },
        parseReportFilter(
          JSON.stringify([
            [
              { field: "employeeId", op: "in", value: [id] },
              offsetFrom("periodStart", offset),
              offsetFrom("periodEnd", "15", "-"),
            ],
          ]),
        ),
        today,
      );
    expect(match("15", "qa")).toBe(true);
    expect(match("16", "qa")).toBe(false);
    expect(match("15", "other")).toBe(false);
  });
  it("inverts relative inequalities and expands department descendants inside an AND group", () => {
    const input = [
      [
        { field: "departmentIds", op: "in", value: ["qa"] },
        { ...offsetFrom("endDate", "16"), op: "lte" },
      ],
      [{ field: "startDate", op: "next_month" }],
    ];
    expect(
      automaticSearchWhere(
        JSON.stringify(input),
        [{ id: "nested", parentId: "qa" }],
        today,
      ),
    ).toEqual({
      OR: [
        {
          AND: [
            { employee: { departmentId: { in: ["qa", "nested"] } } },
            { endDate: { gte: new Date("2026-11-30") } },
          ],
        },
        {
          AND: [
            {
              startDate: {
                gte: new Date("2027-01-01"),
                lte: new Date("2027-01-31"),
              },
            },
          ],
        },
      ],
    });
  });
  it("rejects invalid dates, unsupported fields and malformed offsets", () => {
    for (const condition of [
      { field: "endDate", op: "eq", value: "2026-02-30" },
      offsetFrom("endDate", "-1"),
      offsetFrom("code", "0"),
      { field: "startDate", op: "between", value: today, to: "2026-01-01" },
    ]) {
      expect(() =>
        automaticSearchWhere(JSON.stringify([[condition]]), [], today),
      ).toThrow(BadRequestException);
    }
    expect(() =>
      parseDeviceFilter(JSON.stringify([[offsetFrom("ipAddress", "1")]])),
    ).toThrow(BadRequestException);
    expect(() =>
      parseReportFilter(JSON.stringify([[offsetFrom("periodStart", "1.1")]])),
    ).toThrow(BadRequestException);
  });
});
it("applies strict day offsets on both sides of today", () => {
  const before = (value: string) =>
    matchesDeviceFilter(
      { createdAt: new Date("2026-12-15T01:00Z") },
      parseDeviceFilter(
        JSON.stringify([[{ field: "createdAt", op: "before_today", value }]]),
      ),
      [],
      today,
    );
  expect(before("0")).toBe(true);
  expect(before("1")).toBe(false);
  const after = (value: string) =>
    matchesReport(
      { periodEnd: "2026-12-31" },
      parseReportFilter(
        JSON.stringify([[{ field: "periodEnd", op: "after_today", value }]]),
      ),
      today,
    );
  expect(after("14")).toBe(true);
  expect(after("15")).toBe(false);
  expect(() => before("-1")).toThrow(BadRequestException);
  expect(() => after("1.5")).toThrow(BadRequestException);
  expect(
    automaticSearchWhere(
      JSON.stringify([
        [{ field: "startDate", op: "before_today", value: "365" }],
      ]),
      [],
      today,
    ),
  ).toEqual({ OR: [{ AND: [{ startDate: { lt: new Date("2025-12-16") } }] }] });
});
describe("AT-39 – Trial 584", () => {
  it.each([1, 2])(
    "keeps 42 raw hours and includes mission hours once at factor %i",
    (factor) => {
      const people = [
        {
          id: "qa",
          code: "qa",
          fullName: "Test",
          department: { id: "qa", name: "QA" },
          position: null,
        },
      ];
      const base = {
        employeeId: "qa",
        shift: null,
        checkIn: null,
        checkOut: null,
        workedMinutes: 0,
        lateMinutes: 0,
        earlyMinutes: 0,
        scheduledMinutes: 0,
      };
      const days = [
        {
          ...base,
          date: "2026-12-10",
          overtimeMinutes: 42 * 60,
          convertedMinutes: 42 * 60 * factor,
          reportedMinutes: 42 * 60 * factor,
        },
        {
          ...base,
          date: "2026-12-12",
          overtimeMinutes: 0,
          reportedMinutes: 480,
        },
      ];
      for (const report of [workTimeReport, departmentHoursReport])
        expect(report(people, days).rows[0].cells).toMatchObject({
          overtime: 42,
          converted: 42 * factor,
          total: 8 + 42 * factor,
        });
    },
  );
});
