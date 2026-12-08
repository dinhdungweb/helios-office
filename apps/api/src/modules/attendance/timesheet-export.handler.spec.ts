import { BadRequestException } from "@nestjs/common";
import { TimesheetExportHandler } from "./timesheet-export.handler";

const cell = (date: string, overrides: Record<string, unknown> = {}) => ({
  date,
  id: null,
  status: null,
  shiftCode: "HC",
  shiftColor: null,
  checkIn: null,
  checkOut: null,
  workedMinutes: 0,
  workUnits: 0,
  paidLeaveUnits: 0,
  lateMinutes: 0,
  earlyMinutes: 0,
  outsideShiftMinutes: 0,
  adjusted: false,
  needsExplanation: false,
  ...overrides
});

const month = {
  month: "2026-02",
  dates: [
    { date: "2026-02-02", weekday: 1, holiday: null },
    { date: "2026-02-03", weekday: 2, holiday: null },
    { date: "2026-02-07", weekday: 6, holiday: null },
    { date: "2026-02-16", weekday: 1, holiday: { name: "Tết", type: "holiday" } }
  ],
  items: [
    {
      employee: { id: "e1", code: "HL-003", fullName: "Khang", department: { id: "d1", name: "Bán hàng" } },
      confirmation: { status: "feedback" },
      cells: [
        cell("2026-02-02", {
          id: "r1",
          status: "late",
          workedMinutes: 468,
          workUnits: 0.98,
          lateMinutes: 12,
          checkIn: new Date("2026-02-02T08:12:00+07:00"),
          checkOut: new Date("2026-02-02T17:00:00+07:00"),
          adjusted: true
        }),
        cell("2026-02-03", { id: "r2", status: "absent" }),
        cell("2026-02-07", { shiftCode: null }),
        cell("2026-02-16", { id: "r3", status: "holiday", paidLeaveUnits: 1 })
      ],
      totals: { lateCount: 1, lateMinutes: 12, totalUnits: 1.98 }
    }
  ]
};

function setup() {
  const timesheets = { fullMonth: jest.fn().mockResolvedValue(month) };
  const handler = new TimesheetExportHandler(timesheets as never, { registerExport: jest.fn() } as never);
  return { handler, timesheets };
}

describe("TimesheetExportHandler (AT-18)", () => {
  it("validates the month and an optional department", () => {
    const { handler } = setup();
    expect(handler.parseParams({ month: "2026-02", departmentId: "d1" })).toEqual({ month: "2026-02", departmentId: "d1" });
    expect(() => handler.parseParams({ month: "02-2026" })).toThrow(BadRequestException);
    expect(handler.fileName({ month: "2026-02" })).toBe("bang-cham-cong-2026-02.xlsx");
  });

  it("exports separate holiday/paid leave columns, reasons and period balances, hiding future/pre-employment cells", async () => {
    const { handler, timesheets } = setup();
    timesheets.fullMonth.mockResolvedValue({ ...month, today: "2026-02-16", leaveReasons: [{ code: "annual", name: "Phép năm", paid: true, symbol: "P" }], items: [{
      ...month.items[0], leaveTotals: { annual: 1 }, leavePeriod: { opening: 3, used: 1, closing: 2 },
      cells: [cell("2026-02-02", { status: "leave", workUnits: 0, paidLeaveUnits: 1, holidayUnits: 0, leavePaidUnits: 1, leaveUnpaidUnits: 0, leave: [{ code: "annual", name: "Phép năm", paid: true, units: 1, symbol: "P" }] }), cell("2026-02-03", { status: "holiday", holidayUnits: 1, leavePaidUnits: 0, paidLeaveUnits: 1 }), cell("2026-02-07", { status: "on_time", employed: false, workedMinutes: 480 }), cell("2026-02-20", { status: "on_time", workedMinutes: 480 }), cell("2026-02-16", { shiftCode: null })],
      totals: { holidayUnits: 1, paidLeaveUnits: 1, totalUnits: 2 }
    }] });
    const [summary, detail] = await handler.sheets({ month: "2026-02" }, { accountId: "a", employeeId: null, scope: { level: "company" } });
    expect(summary.columns.map(c => c.header)).toEqual(expect.arrayContaining(["Phép năm (P)", "Công lễ", "Công nghỉ có lương", "Phép đầu kỳ", "Phép đã dùng trong tháng", "Phép cuối kỳ"]));
    expect(summary.rows[0]).toMatchObject({ d02: "0 P", d03: "0 L", d07: null, d20: null, d16: "– L", holidayUnits: 1, paidLeaveUnits: 1, totalUnits: 2, "leave:annual": 1, leaveOpening: 3, leaveUsed: 1, leaveClosing: 2 });
    expect(detail.rows).toHaveLength(2);
    expect(detail.rows[0]).toMatchObject({ holidayUnits: 0, paidLeaveUnits: 1, leaveReasons: "Phép năm: 1 (có lương)" });
    expect(detail.rows[1]).toMatchObject({ holidayUnits: 1, paidLeaveUnits: 0 });
  });

  it("writes the month with one column per day and a sheet of days", async () => {
    const { handler, timesheets } = setup();
    const scope = { level: "company" as const };

    const [monthSheet, detailSheet] = await handler.sheets({ month: "2026-02" }, { accountId: "acc-1", employeeId: null, scope });

    expect(timesheets.fullMonth).toHaveBeenCalledWith(scope, { month: "2026-02" });
    expect(monthSheet.title).toBe("Bảng công 02-2026");
    expect(monthSheet.columns.map((column) => column.header).slice(4, 8)).toEqual(["02 T2", "03 T3", "07 T7", "16 T2"]);
    expect(monthSheet.rows[0]).toMatchObject({ index: 1, code: "HL-003", d02: 7.8, d03: "X", d07: "N", d16: "0 L", lateMinutes: 12, totalUnits: 1.98, confirmation: "Có phản hồi" });

    expect(detailSheet.rows).toHaveLength(3);
    expect(detailSheet.rows[0]).toMatchObject({ code: "HL-003", weekday: "T2", shift: "HC", checkIn: "08:12", checkOut: "17:00", status: "Đi muộn", lateMinutes: 12, workedHours: 7.8, adjusted: "Có" });
    expect(detailSheet.rows[2]).toMatchObject({ status: "Nghỉ lễ", holidayUnits: 1 });
  });
});
