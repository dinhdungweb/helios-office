import { AttendanceReportsService } from "./attendance-reports.service";

const day = "2026-10-07";
const period = { from: day, to: day };
const user = { account: { adminRole: "system_admin" } } as Parameters<AttendanceReportsService["report"]>[0];

function fixture(overtime?: {requesterId: string; payload: Record<string, unknown>}[], offsets: number[] = [], pairing = "first_last") {
  const employees = ["a", "b", "c"].map(id => ({
    id, code: id, fullName: id, departmentId: "sales", department: { id: "sales", name: "Sales" }
  }));
  const reasons = [
    { id: "client", name: "Gặp khách hàng", departmentIds: ["sales"] },
    { id: "away", name: "Công tác", departmentIds: [] },
    { id: "restricted", name: "Ngoài phạm vi", departmentIds: ["private"] }
  ].map(reason => ({ ...reason, positionIds: [], accountIds: [] }));
  const prisma = {
    attendancePolicy: { findUnique: async () => ({ punchPairing: pairing }) },
    attendanceRawLog: { findMany: async () => offsets.map(offset => ({
      employeeId: "a", direction: null,
      punchTime: new Date(+new Date("2026-11-30T23:00:00+07:00") + offset * 60000),
    })) },
    attendanceAdjustment: { findMany: async () => [] },
    attendanceRecalcJob: { findMany: async () => [] },
    attendanceReportViewerGroup: { findMany: async () => [] },
    attendanceReportViewer: { findMany: async () => [] },
    absenceReason: { findMany: async () => reasons },
    employee: { findMany: async () => employees },
    request: { findMany: async ({where}: {where: {type: string; fromDate: {lte: Date}; toDate: {gte: Date}}}) => where.type === "absence"
      ? [{requesterId: "a", payload: { kind: "company", ranges: [
        { date: day, reasonId: "client", minutes: 30 }, { date: day, reasonId: "away", minutes: 60 },
        { date: day, reasonId: "old", reasonName: "Đã ngừng", minutes: 15 },
        { date: day, minutes: 45 }, { date: "2026-10-08", reasonId: "other", reasonName: "Khác kỳ", minutes: 60 }
      ] }}]
      : overtime?.filter(({ payload }) => {
          if (typeof payload.date !== "string") return true;
          const date = new Date(payload.date);
          return date >= where.toDate.gte && date <= where.fromDate.lte;
        }) ?? employees.map(e => ({ requesterId: e.id, payload: { date: day, fromTime: "18:00", toTime: "19:00", minutes: 60 }}))
    },
    attendanceDay: { findMany: async () => [{ employeeId: "b", workDate: new Date(day),
      checkIn: new Date(day + "T10:00Z"), checkOut: new Date(day + "T11:30Z") }] }
  };
  const scopes = { resolve: async () => ({}), employeeWhere: () => ({}) };
  const calculation = { timezone: async () => "Asia/Ho_Chi_Minh" };
  return new AttendanceReportsService(prisma as never, scopes as never, {} as never, calculation as never);
}

describe("AT-39 report data used by the screen and Excel", () => {
  it("preserves each scoped reason, legacy category and archived snapshot", async () => {
    const report = await fixture().report(user, "absence", period);
    expect(report.columns.slice(4).map(c => c.label)).toEqual(["Công tác", "Đã ngừng", "Gặp khách hàng", "Việc công ty", "Việc riêng"]);
    expect(report.rows[0].cells).toMatchObject({
      "kind:client": "30p", "kind:away": "1h", "kind:old": "15p", "kind:company": "45p", "kind:personal": null
    });
  });
  it("honors each approved row of an overtime request with mixed compensation and closing rules", async () => {
    const service = fixture([{ requesterId:"a", payload:{
      compensatory:{}, attendanceCloseRequested:false, ranges:[
        { date:day, fromTime:"18:00", toTime:"20:00", minutes:120, kind:"weekday", compensationMode:"work" },
        { date:day, fromTime:"20:00", toTime:"21:00", minutes:60, kind:"weekday", compensationMode:"leave", attendanceCloseRequested:true }
      ]
    }}]);
    const daily = await service.report(user, "overtime", period);
    expect(daily.rows.map(r=>[r.cells.hours, r.cells.leaveHours, r.cells.yearHours, r.cells.yearLeaveHours]))
      .toEqual([[2,null,2,1],[null,1,2,1]]);
    const actual = await service.report(user, "overtime-actual", period);
    expect(actual.rows.map(r=>[r.cells.status, r.cells.hours])).toEqual([["Có",2],["Không",null]]);
  });
  it("AT-39 uses the final year only for the request report, before paging, and keeps actual overtime across years", async () => {
    const entry = (date: string, minutes: number, compensationMode = "work", requesterId = "a") => ({
      requesterId, payload: { date, minutes, compensationMode, fromTime: "18:00",
        toTime: minutes === 120 ? "20:00" : minutes === 30 ? "18:30" : "19:00" }
    });
    const service = fixture([
      entry("2026-01-01", 120), entry("2026-12-30", 30, "leave"), entry("2026-12-31", 60),
      entry("2027-01-01", 60), entry("2027-12-31", 120, "leave"), entry("2027-01-01", 120, "work", "b")
    ]);
    const query = { from: "2026-12-31", to: "2027-01-01" };
    const all = await service.report(user, "overtime", query);
    expect(all.total).toBe(2);
    expect(all.rows.map(({cells}) => [cells.code, cells.date, cells.hours, cells.yearHours, cells.yearLeaveHours]))
      .toEqual([["a", query.to, 1, 1, 2], ["b", query.to, 2, 2, null]]);
    const page = await service.report(user, "overtime", { ...query, page: 2, limit: 1 });
    expect(page).toMatchObject({ total: 2, pageCount: 2, rows: [all.rows[1]] });
    const prior = await service.report(user, "overtime", { from: query.from, to: query.from });
    expect(prior).toMatchObject({total: 1, rows: [{cells: {date: query.from, hours: 1, yearHours: 3, yearLeaveHours: 0.5}}]});
    const actual = await service.report(user, "overtime-actual", query);
    expect(actual.rows.map(r => r.cells.date)).toEqual([query.from, query.to, query.to]);
  });

  it("AT-39 clips rows within a single cross-year approval and keeps the full year for totals", async () => {
    const range = (date: string) => ({ date, fromTime: "19:00", toTime: "20:30", minutes: 90, compensationMode: "leave" });
    const service = fixture([{ requesterId: "a", payload: { attendanceCloseRequested: false,
      ranges: [range("2025-12-31"), range("2026-01-05"), range("2026-02-03")] } }]);
    const from = "2025-12-01";
    expect((await service.report(user, "overtime", { from, to: "2026-01-01" })).total).toBe(0);
    const report = await service.report(user, "overtime", { from, to: "2026-01-31" });
    expect(report).toMatchObject({total: 1, rows: [{cells: {date: "2026-01-05", leaveHours: 1.5, yearLeaveHours: 3}}]});
  });

  it("applies actual overtime status before counting and paging", async () => {
    const service = fixture();
    const all = await service.report(user, "overtime-actual", period);
    const yes = await service.report(user, "overtime-actual", { ...period, workStatus: "yes", limit: 1 });
    const no = await service.report(user, "overtime-actual", { ...period, workStatus: "no", limit: 1, page: 2 });
    expect(all.total).toBe(3);
    expect(yes).toMatchObject({ total: 1, pageCount: 1, rows: [{ cells: { code: "b", status: "Có", hours: 0.5 } }] });
    expect(no).toMatchObject({ total: 2, pageCount: 2, rows: [{ cells: { code: "c", status: "Không" } }] });
  });
});

it("AT-39 intersects position with department and account scope before selecting report rows", async () => {
  const findMany = jest.fn().mockResolvedValue([]);
  const prisma = {
    attendanceReportViewerGroup: { findMany: async () => [] },
    attendanceReportViewer: { findMany: async () => [] },
    employee: { findMany, count: async () => 0 },
    request: { findMany: async () => [] }
  };
  const scopes = { resolve: async () => ({}), employeeWhere: () => ({ id: { in: ["a"] } }) };
  const service = new AttendanceReportsService(prisma as never, scopes as never, {} as never,
    { timezone: async () => "Asia/Ho_Chi_Minh" } as never);
  const result = await service.report(user, "overtime", { ...period, departmentIds: "d1,d2", positionId: "pos1" });
  expect(findMany.mock.calls[0][0].where.AND).toEqual(expect.arrayContaining([
    { id: { in: ["a"] } }, { departmentId: { in: ["d1", "d2"] } }, { positionId: "pos1" }
  ]));
  expect(result.total).toBe(0);
});

it.each([
  { offsets: [-10, 45, 75, 165], pairing: "first_last", actual: "22:50 - 01:45 01/12", hours: 2.5 },
  { offsets: [-10, 45, 75], pairing: "first_last", actual: "22:50 - 00:15 01/12", hours: 1.25 },
  { offsets: [-10, 45, 75, 165], pairing: "pairs", actual: "22:50 - 01:45 01/12", hours: 2 },
  { offsets: [-10], pairing: "first_last", actual: null, hours: null },
  { offsets: [-900, -360, 540, 1080], pairing: "first_last", actual: null, hours: null },
])("LV-39 reports overnight leave without an attendance day for $offsets in $pairing", async ({offsets, pairing, actual, hours}) => {
  const date = "2026-11-30";
  const service = fixture(["a", "c"].map(requesterId => ({ requesterId, payload: {
    date, fromTime: "23:00", toTime: "01:30", minutes: 150,
    compensationMode: "leave", attendanceCloseRequested: true,
  }})), offsets, pairing);
  const report = await service.report(user, "overtime-actual", { from: date, to: date });
  expect(report.rows.map(r => r.cells)).toMatchObject([
    {code: "a", date, actual, hours, status: hours ? "Có" : "Không"},
    {code: "c", date, actual: null, hours: null, status: "Không"},
  ]);
});

it("AT-39 Trial 551 counts previous-year compensatory hours in both December reports", async () => {
  const date = "2025-12-30";
  const service = fixture([{ requesterId: "a", payload: {
    date, fromTime: "19:00", toTime: "19:45", minutes: 45, kind: "weekday",
    attendanceCloseRequested: false, compensationMode: "leave",
  } }]);
  const december = { from: "2025-12-01", to: "2025-12-31" };
  expect(await service.report(user, "overtime", december)).toMatchObject({
    total: 1, rows: [{ cells: { date, hours: null, leaveHours: 0.75, yearHours: null, yearLeaveHours: 0.75 } }],
  });
  expect(await service.report(user, "overtime-actual", december)).toMatchObject({
    total: 1, rows: [{ cells: { date, window: "19:00 - 19:45", actual: "19:00 - 19:45", hours: 0.75, status: "Có" } }],
  });
});
