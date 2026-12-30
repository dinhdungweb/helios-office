import { LeaveReportService } from "./leave-report.service";

describe("AT-34 / LV-39 separate annual leave from compensatory time", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date("2026-12-30T03:00:00Z") });
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const employee = { id: "qa", code: "QA", fullName: "QA", startDate: new Date("2026-01-01"), endDate: null };
  function report(leaveTypeId: string | null) {
    const annual = {
      employeeId: employee.id,
      leaveTypeId: "annual-id",
      leaveType: { code: "annual" },
      transactions: [],
      entitled: 2,
      adjusted: 0,
      used: 0,
      expired: 0,
      pending: 0,
      carriedOver: 0,
    };
    const comp = {
      ...annual,
      leaveTypeId: "comp-id",
      leaveType: { code: "special" },
      entitled: 0,
      adjusted: 0.5,
      used: 0.13,
      transactions: [
        {
          field: "adjusted",
          kind: "adjust",
          amount: 0.5,
          effectiveDate: new Date("2026-12-20"),
          reason: "compensatory",
        },
        {
          field: "used",
          kind: "use",
          amount: 0.13,
          effectiveDate: new Date("2026-12-23"),
          reason: "compensatory",
        },
      ],
    };
    const db = {
      employee: { findMany: async () => [employee], findUnique: async () => employee },
      leaveBalance: {
        findMany: async ({ where }: { where: { year: number } }) => (where.year === 2026 ? [annual, comp] : []),
      },
      adminSetting: {
        findUnique: async () => (leaveTypeId ? { payload: { minutesPerDay: 480, leaveTypeId } } : null),
      },
      leaveManualEntry: { findMany: async () => [] },
      leavePolicyState: { findMany: async () => [] },
    };
    const scopes = {
      employeeWhere: () => ({}),
      resolve: async () => ({ level: "self" }),
      assertEmployeeInScope: async () => {},
    };
    return new LeaveReportService(db as never, scopes as never, {} as never, {} as never);
  }
  it("omits a dedicated balance from annual, monthly and history views and the export source", async () => {
    const service = report("comp-id");
    const [summary] = await service.load({ year: 2026 }, {} as never);
    expect(summary.total.closing).toBe(2);
    const detail = await service.detail({ account: { employeeId: "qa" } } as never, "qa");
    expect(detail.annual[0].total.closing).toBe(2);
    expect(detail.months.find((r) => r.year === 2026 && r.month === 12)?.total.closing).toBe(2);
    expect(detail.history.some((h) => h.note === "compensatory")).toBe(false);
  });
  it.each([null, "annual-id", "other-id"])(
    "preserves the original ledger for a shared or unrelated policy %s",
    async (id) => {
      const [row] = await report(id).load({ year: 2026 }, {} as never);
      expect(row.total.closing).toBeCloseTo(2.37);
    },
  );
});
