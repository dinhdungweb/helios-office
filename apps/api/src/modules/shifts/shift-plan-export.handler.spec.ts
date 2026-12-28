import { ShiftPlanExportHandler } from "./shift-plan-export.handler";

const row = (id: string) => ({
  id, title: `Phiếu ${id}`, kind: "individual", category: "regular", mode: "weekly", active: true, withdrawnAt: null, approvalRequest: null,
  from: new Date("2026-12-01"), to: null, createdAt: new Date("2026-12-01T18:00:00Z"), departments: ["HR", "IT"], positions: [], jobTitles: [],
  people: [], creator: null, autoAttendance: null, fileCount: 2
});
function setup() {
  const planning = { planList: jest.fn().mockResolvedValue({ items: [row("1"), row("2")] }) };
  return { planning, handler: new ShiftPlanExportHandler(planning as never, { registerExport: jest.fn() } as never) };
}
const context = { accountId: "a", employeeId: null, scope: { level: "company", departmentIds: [], employeeIds: [] } } as never;

describe("AT-58 shift plan export", () => {
  it("writes the chosen fields of the ticked slips within the saved scope", async () => {
    const { handler, planning } = setup();
    const params = handler.parseParams({ status: "pending", fields: '["title","createdAt","to","departments","active"]', ids: '["2"]' });
    const [sheet] = await handler.sheets(params, context);
    expect(planning.planList).toHaveBeenCalledWith(expect.objectContaining({ level: "company" }), expect.objectContaining({ status: "pending", export: "all" }));
    expect(sheet.columns.map(({ header }) => header)).toEqual(["Tiêu đề", "Ngày tạo", "Đến ngày", "Phòng ban", "Trạng thái"]);
    expect(sheet.rows).toEqual([{ title: "Phiếu 2", createdAt: "02/12/2026", to: "--", departments: "HR, IT", active: "Đã duyệt" }]);
  });

  it("refuses unknown fields and broken filters before the job starts", () => {
    const { handler } = setup();
    for (const params of [{ fields: '["salary"]' }, { fields: "[]" }, { fields: "{" }, { filter: '[[{"field":"salary","op":"eq"}]]' }, { sort: "salary" }, { ids: "[]" }]) {
      expect(() => handler.parseParams(params)).toThrow();
    }
  });
});
