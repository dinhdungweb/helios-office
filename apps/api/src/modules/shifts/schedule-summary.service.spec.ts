jest.mock("jose", () => ({}));
import { ScheduleSummaryService } from "./schedule-summary.service";
it("uses the full template cycle for matching groups and only assigned shifts outside groups", async () => {
  const prisma = { adminSetting: { findUnique: jest.fn().mockResolvedValue(null) }, leaveBalance: { findMany: jest.fn().mockResolvedValue([]) } };
  const standards = { resolverFor: jest.fn().mockResolvedValue(() => ({ units: 13, mode: "schedule" })) };
  const service = new ScheduleSummaryService(prisma as never, standards as never);
  const employees = ["in","out"].map(id => ({
    id, startDate: null, endDate: "2026-12-17", position: null, department: { id },
    days: [
      { date: "2026-12-01", source: "company" as const, shiftIds: ["s"] },
      { date: "2026-12-02", source: "department" as const, shiftIds: ["s"] },
      { date: "2026-12-17", source: "assignment" as const, shiftIds: ["s"] },
      { date: "2026-12-18", source: "assignment" as const, shiftIds: ["s"] }
    ]
  }));
  const result = await service.load("2026-12-01","2026-12-31",employees,[{id:"s",workUnits:1,requiredMinutes:480}],[1,2,3,4,5],[
    {mode:"custom",departmentIds:["in"],positionIds:[],expression:"=TOTAL_DAY-TOTAL_SUNDAY-1"}
  ]);
  expect(result.get("in")).toMatchObject({standardUnits:26,workUnits:3});
  expect(result.get("out")).toMatchObject({standardUnits:1,workUnits:3});
});
it("applies template standards, multiple shifts and employment boundaries without substituting attendance results", async () => {
  const prisma = { adminSetting: { findUnique: jest.fn().mockResolvedValue(null) }, leaveBalance: { findMany: jest.fn().mockResolvedValue([]) } };
  const standards = { resolverFor: jest.fn().mockResolvedValue((_target: unknown, schedule: { units: number }) => ({ units: schedule.units, mode: "schedule" })) };
  const service = new ScheduleSummaryService(prisma as never, standards as never);
  const result = await service.load("2026-12-01", "2026-12-03", [{
    id: "e1", startDate: "2026-12-02", endDate: null, position: null, department: { id: "d1" },
    days: [{ date: "2026-12-01", source: "assignment", shiftIds: ["hc"] }, { date: "2026-12-02", source: "assignment", shiftIds: ["hc", "half"] }, { date: "2026-12-03", source: "none", shiftIds: [] }]
  }], [{ id: "hc", workUnits: 1, requiredMinutes: 480 }, { id: "half", workUnits: 0.5, requiredMinutes: 240 }], [1, 2, 3, 4, 5], [
    { mode: "scheduled_shifts", departmentIds: ["d1"], positionIds: [], expression: "" }
  ]);
  expect(result.get("e1")).toMatchObject({ workUnits: 1.5, totalHours: 12, standardUnits: 2, annual: { opening: 0, used: 0, closing: 0 } });
});
it("leaves holidays out of the planned total but keeps them in the standard units", async () => {
  const prisma = { adminSetting: { findUnique: jest.fn().mockResolvedValue(null) }, leaveBalance: { findMany: jest.fn().mockResolvedValue([]) } };
  const standards = { resolverFor: jest.fn().mockResolvedValue((_target: unknown, schedule: { units: number }) => ({ units: schedule.units, mode: "schedule" })) };
  const service = new ScheduleSummaryService(prisma as never, standards as never);
  const result = await service.load("2026-12-01", "2026-12-02", [{
    id: "e1", startDate: null, endDate: null, position: null, department: { id: "d1" },
    days: [{ date: "2026-12-01", source: "company", shiftIds: ["hc"] }, { date: "2026-12-02", source: "company", shiftIds: ["hc"], holiday: { name: "Lễ QA" } }]
  }], [{ id: "hc", workUnits: 1, requiredMinutes: 480 }], [1, 2, 3, 4, 5]);
  expect(result.get("e1")).toMatchObject({ workUnits: 1, totalHours: 8, standardUnits: 2 });
});
