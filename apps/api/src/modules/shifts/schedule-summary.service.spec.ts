jest.mock("jose", () => ({}));
import { ScheduleSummaryService } from "./schedule-summary.service";
it("applies template standards, multiple shifts and employment boundaries without substituting attendance results", async () => {
  const prisma = { adminSetting: { findUnique: jest.fn().mockResolvedValue(null) }, leaveBalance: { findMany: jest.fn().mockResolvedValue([]) } };
  const standards = { resolverFor: jest.fn().mockResolvedValue((_target: unknown, schedule: { units: number }) => ({ units: schedule.units, mode: "schedule" })) };
  const service = new ScheduleSummaryService(prisma as never, standards as never);
  const result = await service.load("2026-12-01", "2026-12-03", [{
    id: "e1", startDate: "2026-12-02", endDate: null, position: null, department: { id: "d1" },
    days: [{ date: "2026-12-01", shiftIds: ["hc"] }, { date: "2026-12-02", shiftIds: ["hc", "half"] }, { date: "2026-12-03", shiftIds: [] }]
  }], [{ id: "hc", workUnits: 1, requiredMinutes: 480 }, { id: "half", workUnits: 0.5, requiredMinutes: 240 }], [1, 2, 3, 4, 5], [
    { mode: "scheduled_shifts", departmentIds: ["d1"], positionIds: [], expression: "" }
  ]);
  expect(result.get("e1")).toMatchObject({ workUnits: 1.5, totalHours: 12, standardUnits: 2, annual: { opening: 0, used: 0, closing: 0 } });
});
