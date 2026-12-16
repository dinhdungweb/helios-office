import { LeaveReportService } from "./leave-report.service";
describe("AT-34 recalculate through today", () => {
  it("replays in chronological order, including current year, skipping years before employment", async () => {
    const year = Number(
      new Intl.DateTimeFormat("en", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
      }).format(new Date()),
    );
    const recalculate = jest.fn().mockResolvedValue(true),
      assertEmployeeInScope = jest.fn();
    const service = new LeaveReportService(
      {
        employee: {
          findUnique: async () => ({
            startDate: new Date(year - 2 + "-06-01Z"),
          }),
        },
        leaveType: { findUnique: async () => ({ id: "annual" }) },
      } as never,
      { resolve: jest.fn(), assertEmployeeInScope } as never,
      {} as never,
      {} as never,
      { recalculate } as never,
    );
    const actor = { account: { id: "qa" } } as never;
    await service.recalculate(actor, "emp", year - 3);
    expect(recalculate.mock.calls.map((c) => c[1])).toEqual([
      year - 2,
      year - 1,
      year,
    ]);
    expect(assertEmployeeInScope).toHaveBeenCalledTimes(1);
    await expect(
      service.recalculate(actor, "emp", year + 1),
    ).rejects.toMatchObject({ status: 400 });
    expect(recalculate).toHaveBeenCalledTimes(3);
    recalculate.mockClear();
    await service.recalculate(actor, "emp", year - 1, 11);
    expect(recalculate.mock.calls.map(c => [c[1],c[5]])).toEqual([[year - 1,11],[year,undefined]]);
  });
});
