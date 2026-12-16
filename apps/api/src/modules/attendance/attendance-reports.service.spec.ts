import { AttendanceReportsService } from "./attendance-reports.service";

const day = "2026-10-07";
const period = { from: day, to: day };
const user = { account: { adminRole: "system_admin" } } as Parameters<AttendanceReportsService["report"]>[0];

function fixture() {
  const employees = ["a", "b", "c"].map(id => ({
    id, code: id, fullName: id, departmentId: "sales", department: { id: "sales", name: "Sales" }
  }));
  const reasons = [
    { id: "client", name: "Gặp khách hàng", departmentIds: ["sales"] },
    { id: "away", name: "Công tác", departmentIds: [] },
    { id: "restricted", name: "Ngoài phạm vi", departmentIds: ["private"] }
  ].map(reason => ({ ...reason, positionIds: [], accountIds: [] }));
  const prisma = {
    attendanceReportViewer: { findMany: async () => [] },
    absenceReason: { findMany: async () => reasons },
    employee: { findMany: async () => employees },
    request: { findMany: async ({where}: {where: {type: string}}) => where.type === "absence"
      ? [{requesterId: "a", payload: { kind: "company", ranges: [
        { date: day, reasonId: "client", minutes: 30 }, { date: day, reasonId: "away", minutes: 60 },
        { date: day, reasonId: "old", reasonName: "Đã ngừng", minutes: 15 },
        { date: day, minutes: 45 }, { date: "2026-10-08", reasonId: "other", reasonName: "Khác kỳ", minutes: 60 }
      ] }}]
      : employees.map(e => ({ requesterId: e.id, payload: { date: day, fromTime: "18:00", toTime: "19:00", minutes: 60 }}))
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
