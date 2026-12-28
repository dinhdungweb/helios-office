import { BadRequestException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ShiftPlanningService } from "./shift-planning.service";

const user = { account: { id: "account" } } as unknown as AuthenticatedUser;
const company = { level: "company", departmentIds: [], employeeIds: [] };
const people = [
  { id: "an", code: "NV1", fullName: "An", department: { id: "hr", name: "Nhân sự" }, position: { id: "lead", name: "Trưởng nhóm" }, jobTitle: null },
  { id: "binh", code: "NV2", fullName: "Bình", department: { id: "it", name: "Công nghệ" }, position: null, jobTitle: { id: "dev", name: "Lập trình" } }
];
const approval = (status: string) => ({ request: { id: `r-${status}`, code: "D1", status, round: 1, needsAttention: false, decidedAt: null,
  steps: [{ name: "Duyệt", status: "active", round: 1, assignees: [{ status: "pending", employee: { id: "boss", fullName: "Sếp" } }] }] } });
const plan = (id: string, employeeId: string, extra: object = {}, config: object = {}) => ({
  id, title: `Phiếu ${id}`, active: false, from: new Date("2026-12-01"), to: null, createdAt: new Date(`2026-12-0${id}T03:00:00Z`), updatedAt: new Date(),
  createdById: "account", withdrawnAt: null, approvalLink: null, scope: company,
  config: { kind: "individual", category: "regular", mode: "weekly", conditions: [], rows: [{ employeeIds: [employeeId], slots: {} }], ...config }, ...extra
});

function setup(plans: object[] = [], requests: object[] = []) {
  const prisma = {
    shiftAssignmentPlan: { findMany: jest.fn().mockResolvedValue(plans) },
    request: { findMany: jest.fn().mockResolvedValue(requests) },
    employee: { findMany: jest.fn().mockResolvedValue(people) },
    department: { findMany: jest.fn().mockResolvedValue([]) },
    jobPosition: { findMany: jest.fn().mockResolvedValue([]) },
    jobTitle: { findMany: jest.fn().mockResolvedValue([]) },
    userAccount: { findMany: jest.fn().mockResolvedValue([{ id: "account", displayName: "HR" }]) }
  };
  const scopes = { resolve: jest.fn().mockResolvedValue(company), employeeWhere: jest.fn().mockReturnValue({}) };
  return new ShiftPlanningService(prisma as never, scopes as never);
}
const filter = (...groups: object[][]) => JSON.stringify(groups);

describe("AT-58 shift planning lists", () => {
  const plans = [
    plan("1", "an", { active: true, approvalLink: approval("approved") }),
    plan("2", "binh", { approvalLink: approval("pending") }, { kind: "mobile", category: "rotating", rows: [{ employeeIds: ["binh"], slots: {}, autoAttendance: true }] }),
    plan("3", "an", { approvalLink: approval("rejected") }),
    plan("4", "an", { withdrawnAt: new Date(), approvalLink: approval("approved") }),
    plan("5", "an", { approvalLink: approval("approved") })
  ];

  it("counts every slip not approved yet under Chưa Duyệt, not replaced ones", async () => {
    const result = await setup(plans).plans(user, { status: "pending" });
    expect(result.counts).toEqual({ all: 5, groups: 0, individual: 4, mobile: 1, pending: 3 });
    expect(result.items.map(({ id }) => id)).toEqual(["4", "3", "2"]);
  });

  it("joins conditions with And inside a group and Or between groups, counts included", async () => {
    const result = await setup(plans).plans(user, { filter: filter(
      [{ field: "departmentId", op: "in", value: ["hr"] }, { field: "status", op: "in", value: ["rejected"] }],
      [{ field: "autoAttendance", op: "in", value: ["yes"] }]
    ) });
    expect(result.items.map(({ id }) => id)).toEqual(["3", "2"]);
    expect(result.counts).toMatchObject({ all: 2, individual: 1, mobile: 1 });
  });

  it("finds withdrawn slips under Chờ duyệt", async () => {
    const result = await setup(plans).plans(user, { filter: filter([{ field: "status", op: "in", value: ["pending"] }]) });
    expect(result.items.map(({ id }) => id)).toEqual(["4", "2"]);
  });

  it("matches the slip ID exactly, dates, people and empty values", async () => {
    const ids = async (condition: object) => (await setup(plans).plans(user, { filter: filter([condition]) })).items.map(({ id }) => id);
    expect(await ids({ field: "id", op: "eq", value: "2" })).toEqual(["2"]);
    expect(await ids({ field: "createdAt", op: "before", value: "2026-12-03" })).toEqual(["2", "1"]);
    expect(await ids({ field: "employeeId", op: "not_in", value: ["an"] })).toEqual(["2"]);
    expect(await ids({ field: "jobTitleId", op: "empty" })).toEqual(["5", "4", "3", "1"]);
    expect(await ids({ field: "departmentId", op: "in" })).toHaveLength(5);
  });

  it("filters by length in days, approval deadline and origin like Trial", async () => {
    const waiting = approval("pending");
    const due = { request: { ...waiting.request, steps: [{ ...waiting.request.steps[0], dueAt: new Date("2026-12-09T18:00:00Z") }] } };
    const slips = [
      plan("1", "an", { to: new Date("2026-12-03") }, { source: "import" }),
      plan("2", "an", { to: new Date("2026-12-01") }),
      plan("3", "an", { approvalLink: due })
    ];
    const ids = async (condition: object) => (await setup(slips).plans(user, { filter: filter([condition]) })).items.map(({ id }) => id);
    // 01/12 đến 03/12 is 2 on Trial; a slip without an end date has no length.
    expect(await ids({ field: "interval", op: "eq", value: "2" })).toEqual(["1"]);
    expect(await ids({ field: "interval", op: "eq", value: "0" })).toEqual(["2"]);
    expect(await ids({ field: "interval", op: "empty" })).toEqual(["3"]);
    expect(await ids({ field: "dueAt", op: "eq", value: "2026-12-10" })).toEqual(["3"]);
    expect(await ids({ field: "source", op: "in", value: ["import"] })).toEqual(["1"]);
    expect(await ids({ field: "source", op: "in", value: ["normal"] })).toEqual(["3", "2"]);
  });

  it("offers only the choices used by visible slips and keeps the row shape", async () => {
    const result = await setup(plans).plans(user, { q: "phiếu 2" });
    expect(result.options.departmentId).toEqual([{ id: "it", name: "Công nghệ" }, { id: "hr", name: "Nhân sự" }]);
    expect(result.options.approverId).toEqual([{ id: "boss", name: "Sếp" }]);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ departments: ["Công nghệ"], people: ["NV2 · Bình"], creator: "HR", autoAttendance: true });
    expect(result.items[0]).not.toHaveProperty("config");
    expect(result.items[0]).not.toHaveProperty("approvers");
  });

  it("rejects unknown fields and operators", async () => {
    await expect(setup(plans).plans(user, { filter: filter([{ field: "salary", op: "eq", value: "1" }]) })).rejects.toBeInstanceOf(BadRequestException);
    await expect(setup(plans).plans(user, { filter: filter([{ field: "kind", op: "contains", value: "x" }]) })).rejects.toBeInstanceOf(BadRequestException);
    await expect(setup().registrations(user, { month: "2026-12", filter: "{" })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("filters registrations by department and shift", async () => {
    const request = (person: object, shiftId: string) => ({ id: shiftId, code: shiftId, status: "approved", requester: person,
      payload: { entries: [{ date: "2026-12-01", shiftId, code: shiftId, name: shiftId }] } });
    const service = setup([], [request(people[0], "HC"), request(people[1], "CA1")]);
    const find = async (condition: object) => (await service.registrations(user, { month: "2026-12", filter: filter([condition]) })).items.map(({ employee }) => employee.id);
    expect(await find({ field: "departmentId", op: "in", value: ["it"] })).toEqual(["binh"]);
    expect(await find({ field: "shiftId", op: "in", value: ["HC"] })).toEqual(["an"]);
    expect((await service.registrations(user, { month: "2026-12" })).options.shiftId).toEqual([{ id: "CA1", name: "CA1" }, { id: "HC", name: "HC" }]);
  });
});
