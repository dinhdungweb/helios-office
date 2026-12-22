import { leaveEditHistory } from "./leave-edit-history";
import { LeaveReportService } from "./leave-report.service";

const row = {
  id: "senior",
  employeeId: "qa",
  effectiveDate: "2026-12-21T00:00:00Z",
  amount: "0.65",
  category: "seniority",
  appliedAmount: 0,
  note: "QA AT34-35",
};
const log = {
  id: "edit",
  createdAt: new Date(),
  beforeValue: [row],
  afterValue: [],
  employee: null,
  actorAccount: { displayName: "QA" },
};
function source(data: unknown[]) {
  return {
    auditLog: { findMany: jest.fn().mockResolvedValue(data) },
    $queryRaw: jest.fn().mockResolvedValue([]),
  };
}

describe("AT-34 edit history", () => {
  it("checks the manager's employee scope before reading any audit data", async () => {
    const db = source([log]);
    const scope = {
      resolve: jest.fn().mockResolvedValue({ level: "department" }),
      assertEmployeeInScope: jest
        .fn()
        .mockRejectedValue(new Error("outside scope")),
    };
    const service = new LeaveReportService(
      db as never,
      scope as never,
      {} as never,
      {} as never,
    );
    await expect(service.editHistory({} as never, "qa", 1)).rejects.toThrow(
      "outside scope",
    );
    expect(scope.resolve).toHaveBeenCalledWith({}, ["permission.leave.manage"]);
    expect(scope.assertEmployeeInScope).toHaveBeenCalledWith(
      { level: "department" },
      "qa",
    );
    expect(db.auditLog.findMany).not.toHaveBeenCalled();
  });
  it("attributes deleted fields only to the removal, never to an earlier partial import", async () => {
    const db = source([
      log,
      {
        ...log,
        id: "import",
        afterValue: [
          { ...row, id: "other", category: "annual", amount: 1, note: "" },
        ],
      },
    ]);
    db.$queryRaw.mockResolvedValue([{ id: "senior", edit: "edit" }]);
    const { items } = await leaveEditHistory(db as never, "qa", 1);
    expect(items[0].changes).toEqual([
      {
        category: "seniority",
        date: "2026-12-21",
        field: "amount",
        before: 0.65,
        after: null,
      },
      {
        category: "seniority",
        date: "2026-12-21",
        field: "note",
        before: "QA AT34-35",
        after: null,
      },
    ]);
    expect(items[1].changes).toEqual([
      {
        category: "annual",
        date: "2026-12-21",
        field: "amount",
        before: null,
        after: 1,
      },
    ]);
  });
  it("keeps zero values, compares numeric amounts and ignores internal fields", async () => {
    const db = source([
      {
        ...log,
        afterValue: [{ ...row, amount: 0, note: "", appliedAmount: 3 }],
      },
      {
        ...log,
        id: "same",
        afterValue: [{ ...row, amount: 0.65, appliedAmount: 2 }],
      },
    ]);
    const { items } = await leaveEditHistory(db as never, "qa", 1);
    expect(items[0].changes[0].after).toBe(0);
    expect(items[0].changes[1].after).toBeNull();
    expect(items[1].changes).toEqual([]);
    expect(JSON.stringify(items)).not.toContain("appliedAmount");
    expect(db.$queryRaw).not.toHaveBeenCalled();
  });
  it("paginates only the selected employee's edits in stable order", async () => {
    const db = source(
      Array.from({ length: 21 }, (_, i) => ({
        ...log,
        id: String(i),
        beforeValue: [],
        afterValue: [row],
      })),
    );
    const data = await leaveEditHistory(db as never, "qa", 2);
    expect(data.hasMore).toBe(true);
    expect(data.items).toHaveLength(20);
    expect(db.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          entityType: "Employee",
          entityId: "qa",
          action: "leave_report.edit",
          source: "domain",
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: 20,
        take: 21,
      }),
    );
  });
});
