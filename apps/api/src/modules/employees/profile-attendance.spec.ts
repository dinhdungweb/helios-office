import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { validate } from "class-validator";
import { COMPANY_ATTENDANCE_TEMPLATE_ID as company } from "../attendance/attendance-template-bootstrap";
import type { AuthenticatedUser } from "../auth/auth.types";
import { profileMetrics, profilePeriods, profilePeriodTotals, type ProfileReportRow } from "./profile-attendance";
import { ProfileAttendanceQuery, ProfileAttendanceService } from "./profile-attendance.service";

const today = "2026-12-30";
const cycle = {
  fromDay: 1,
  toDay: 31,
  endNextMonth: false,
  effectiveFrom: new Date("2025-06-01"),
  effectiveTo: null,
};
const period = { month: "2026-11", from: "2026-11-01", to: "2026-11-30", locked: false };
const saved = { ...period, member: true, lockedAt: new Date("2026-12-01") };
const dates = Array.from({ length: 19 }, (_, i) => new Date(Date.UTC(2025, 5 + i, 1)).toISOString().slice(0, 10));
const actor = { account: { employeeId: "qa", adminRole: "user", id: "member" } } as AuthenticatedUser;
const admin = { account: { id: "admin", adminRole: "system_admin" } } as AuthenticatedUser;
const row = (totalUnits: number, date = "2026-11-03", id = "qa"): ProfileReportRow => ({
  employee: { id },
  totalUnits,
  cells: [{ date, result: { lateMinutes: 12, earlyMinutes: 5, overtimeMinutes: 90 } }],
});

describe("HR-27 / HR-47 Trial's per-board period denominator", () => {
  it.each([
    ["2025-06-01", 19, 10, "0.5"],
    ["2025-08-01", 17, 10, "0.6"],
    ["2026-07-01", 6, 0, "0.0"],
  ] as const)("includes every reported zero starting %s", (from, length, total, average) => {
    const periods = profilePeriods(
      { ...cycle, effectiveFrom: new Date(from) },
      dates,
      [],
      today,
      0,
      "2025-01-01",
      today,
    );
    const [work] = profileMetrics(
      periods.map((p) => ({
        month: p.month,
        units: ["2025-08", "2025-09"].includes(p.month) ? 5 : 0,
        days: new Map(),
      })),
    );
    expect(work.items).toHaveLength(length);
    expect(work.total).toBe(total);
    expect(work.average.toFixed(1)).toBe(average);
    expect(work.items.at(-1)).toEqual({ date: "2026-12", value: 0 });
  });
  it("keeps 48 real periods and computes the average over them rather than 61 calendar months or 27 non-zero months", () => {
    const reports = Array.from({ length: 48 }, (_, i) => ({
      month: String(i),
      units: i < 25 ? 17 : i === 25 ? 2.625 : i === 26 ? 28.125 : 0,
      days: new Map(),
    }));
    const [work] = profileMetrics(reports);
    expect(work.total).toBe(455.75);
    expect(work.average).toBeCloseTo(455.75 / 48);
    expect(work.average.toFixed(1)).toBe("9.5");
  });
  it("handles non-calendar cycles, gaps, effective dates, employment, duplicate sources and future days", () => {
    const months = profilePeriods(
      { ...cycle, fromDay: 26, toDay: 25, endNextMonth: true, effectiveTo: new Date("2026-06-02") },
      ["2025-06-20", "2026-01-04", "2026-01-05", "2026-05-27", "2026-06-04", "2026-12-31"],
      [],
      today,
      0,
      "2025-12-01",
      today,
    );
    expect(months).toEqual([
      { month: "2025-12", from: "2025-12-26", to: "2026-01-25", locked: false },
      { month: "2026-05", from: "2026-05-26", to: "2026-06-02", locked: false },
    ]);
  });
  it("keeps a rostered frozen month after a transfer, and never reconstructs an excluded month from raw dates", () => {
    expect(
      profilePeriods(cycle, ["2026-11-10"], [{ ...saved, member: false }], today, 0, "2026-01-01", today),
    ).toEqual([]);
    expect(profilePeriods(cycle, dates, [saved], today, 1, "2026-12-12", today)).toEqual([
      { ...period, locked: true },
    ]);
    expect(profilePeriods(cycle, dates, [{ ...saved, lockedAt: null }], today, 1, "2026-01-01", today)).toEqual(
      [],
    );
  });
  it("combines split monthly totals without summing raw workdays, de-duplicates daily details and preserves units", () => {
    const first = { ...row(1.375), segment: { from: "2026-11-01", to: "2026-11-10" } };
    const second = { ...row(2.375, "2026-11-12"), segment: { from: "2026-11-11", to: "2026-11-30" } };
    second.cells.push(first.cells[0]);
    const p = profilePeriodTotals(
      period,
      [second, first],
      today,
      new Map([["2026-11-03", 2]]),
      new Map([["2026-11-12", ["P", "P"]]]),
    );
    const ms = profileMetrics([p, { month: "2026-12", days: new Map(), units: 0 }]);
    expect(ms.map((m) => m.total)).toEqual([3.75, 2, 2, 1, 2, 3]);
    expect(ms.map((m) => m.average)).toEqual([1.875, 1, 1, 0.5, 1, 1.5]);
    expect(ms[1].items[0]).toEqual({ date: "2026-11-03", value: 12 });
    expect(ms[3].items).toEqual([{ date: "2026-11-12", value: "P" }]);
    expect(ms[5].items[1].value).toBe(1.5);
  });
  it("does not turn an unresolved MONTH formula into a false zero", () => {
    expect(() =>
      profilePeriodTotals(period, [{ ...row(0), totalUnits: null }], today, new Map(), new Map()),
    ).toThrow(BadRequestException);
    expect(profileMetrics([]).every((m) => m.average === 0 && m.items.length === 0)).toBe(true);
  });
});

describe("Profile attendance isolation", () => {
  function fixture(limit = 0, locked = false) {
    const record = {
      ...cycle,
      subjectMode: "list",
      employeeIds: ["qa"],
      createdById: "admin",
      id: company,
      name: "Company",
    };
    const lock = {
      ...saved,
      from: new Date(period.from),
      to: new Date(period.to),
      templateId: company,
      employeeIds: ["qa"],
    };
    const snapshot = { items: [row(84, "2026-11-01", "other"), row(2)] };
    const db = {
      employee: {
        findUniqueOrThrow: jest.fn(async () => ({
          code: "QA1",
          startDate: new Date("2025-01-02"),
          endDate: null,
        })),
      },
      attendancePolicy: {
        findUniqueOrThrow: async () => ({ timezone: "Asia/Ho_Chi_Minh", personalTimesheetMonths: limit }),
      },
      attendanceTemplate: {
        findMany: async () => [
          { ...record, id: "private", employeeIds: ["other"] },
          { ...record, id: "also" },
          record,
        ],
      },
      department: { findMany: async () => [] },
      attendanceTemplatePeriod: {
        findMany: async () => (locked ? [lock] : []),
        findUnique: jest.fn().mockResolvedValue({ ...lock, snapshot }),
      },
      attendanceDay: { findMany: jest.fn().mockResolvedValue([{ workDate: new Date("2026-11-03") }]) },
      request: { findMany: async () => [] },
      attendanceAdjustment: { findMany: async () => [] },
    };
    const templates = {
      report: jest.fn().mockResolvedValue({ items: [row(8, "2026-11-01", "other"), row(0.75)], pageCount: 1 }),
    };
    return {
      db,
      templates,
      service: new ProfileAttendanceService(
        db as never,
        templates as never,
        {} as never,
        {} as never,
        {} as never,
      ),
    };
  }
  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(Date.parse(today + "T03:00:00Z"));
  });
  afterEach(() => jest.restoreAllMocks());
  it("validates requested IDs and rejects accounts without a personal employee", async () => {
    expect(await validate(Object.assign(new ProfileAttendanceQuery(), { boardId: "../bad" }))).toHaveLength(1);
    const { service } = fixture();
    await expect(service.read({} as never, {})).rejects.toThrow(ForbiddenException);
    await expect(service.read(actor, { boardId: "private" })).rejects.toThrow(NotFoundException);
  });
  it("selects the company board by default and scopes reads to the authenticated employee", async () => {
    const { service, templates } = fixture();
    const r = await service.read(actor, {});
    expect(r.boardId).toBe(company);
    expect(r.boards.map((b) => b.id)).toEqual(["also", company]);
    expect(r.metrics[0].total).toBe(0.75);
    expect(templates.report).toHaveBeenCalledWith(
      actor,
      company,
      expect.objectContaining({ month: "2026-11", limit: 1 }),
      false,
      true,
    );
  });
  it("uses the exact target across pages of similar employee codes", async () => {
    const { service, templates } = fixture();
    templates.report.mockResolvedValueOnce({ items: [row(55, "2026-11-03", "other")], pageCount: 2 });
    const r = await service.read(admin, { boardId: "also" }, "qa");
    expect(r.metrics[0].total).toBe(0.75);
    expect(templates.report).toHaveBeenLastCalledWith(
      admin,
      "also",
      expect.objectContaining({ page: 2, q: "QA1" }),
      false,
      false,
    );
  });
  it("includes an approved extension with no punch or attendance row, and excludes adjustments made after closure", async () => {
    const extension = {
      id: "123",
      code: "TC-2026-000001",
      requesterId: "qa",
      updatedAt: new Date("2026-12-12"),
      payload: {
        entries: [{ date: "2026-11-03", shiftId: "e", code: "EXT", name: "Tăng ca" }],
        windows: [{ date: "2026-11-03", start: 1080, end: 1200 }],
      },
    };
    for (const locked of [false, true]) {
      const { service, db } = fixture(0, locked);
      db.attendanceDay.findMany.mockResolvedValueOnce([]);
      jest.spyOn(db.request, "findMany").mockResolvedValueOnce([extension as never]);
      const r = await service.read(actor, {});
      expect(r.metrics[4].total).toBe(locked ? 0 : 2);
      expect(r.metrics[0].items).toHaveLength(1);
    }
  });
  it("reads only the employee's closed rows in their permitted window", async () => {
    const { service, templates, db } = fixture(1, true);
    const r = await service.read(actor, {});
    expect(r.metrics[0].total).toBe(2);
    expect(templates.report).not.toHaveBeenCalled();
    expect(db.attendanceDay.findMany).not.toHaveBeenCalled();
    db.attendanceTemplatePeriod.findUnique.mockResolvedValueOnce({
      ...saved,
      employeeIds: ["qa"],
      snapshot: null,
    });
    await expect(service.read(actor, {})).rejects.toThrow(BadRequestException);
  });
});
