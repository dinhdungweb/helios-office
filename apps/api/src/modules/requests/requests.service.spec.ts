import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { RequestTypeRegistry } from "../approvals/engine/request-types";
import { RequestsService } from "./requests.service";

const user = (employeeId: string | null, extra: Record<string, unknown> = {}): AuthenticatedUser =>
  ({ sub: "s", roles: [], claims: {}, account: { id: `acc-${employeeId}`, employeeId, adminRole: "user", ...extra } }) as never;

const stored = (overrides: Record<string, unknown> = {}) => ({
  id: "req-1",
  code: "NP-2026-000001",
  type: "leave",
  subType: "annual",
  requesterId: "staff",
  status: "draft",
  title: "Nghỉ phép",
  payload: {},
  fromDate: null,
  toDate: null,
  quantity: null,
  unit: "day",
  workflowVersionId: null,
  workflowVersion: null,
  usedDefaultWorkflow: false,
  needsAttention: false,
  round: 0,
  version: 1,
  submittedAt: null,
  decidedAt: null,
  cancelReason: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  requester: { id: "staff", fullName: "Nhân viên" },
  steps: [],
  followers: [],
  ...overrides
});

function setup(options: { grants?: string[]; request?: Record<string, unknown> } = {}) {
  const request = stored(options.request);
  const tx = {
    request: {
      create: jest.fn(async ({ data }) => ({ ...stored(), ...data, id: "req-new" })),
      findUnique: jest.fn().mockResolvedValue(request),
      updateMany: jest.fn().mockResolvedValue({ count: 1 })
    },
    requestFollower: { createMany: jest.fn(), deleteMany: jest.fn() },
    employee: { count: jest.fn(async ({ where }) => where.id.in.length) },
    approvalAction: { create: jest.fn() },
    auditLog: { create: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([{ value: BigInt(42) }])
  };
  const prisma = {
    ...tx,
    request: { ...tx.request, findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0), groupBy: jest.fn().mockResolvedValue([]) },
    approvalAssignee: { count: jest.fn().mockResolvedValue(0) },
    leaveType: { findMany: jest.fn().mockResolvedValue([]) },
    requestFollower: { ...tx.requestFollower, count: jest.fn().mockResolvedValue(0) },
    employee: { ...tx.employee, findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn().mockResolvedValue({ departmentId: "sales" }) },
    $transaction: jest.fn(async (run: (client: typeof tx) => unknown) => run(tx))
  };
  const dataScope = {
    grantsFor: jest.fn(async (_id: string, keys: string[]) => keys.filter((key) => options.grants?.includes(key)).map((key) => ({ key }))),
    resolve: jest.fn().mockResolvedValue({ level: "department", departmentIds: ["sales"], employeeIds: ["hr"] }),
    employeeWhere: jest.fn().mockReturnValue({ departmentId: { in: ["sales"] } })
  };
  const engine = { submit: jest.fn().mockResolvedValue([]), dispatch: jest.fn(), recall: jest.fn(), cancel: jest.fn(), decide: jest.fn().mockResolvedValue(request) };
  const registry = new RequestTypeRegistry();
  const handler = {
    type: "leave",
    prepare: jest.fn(async (payload: unknown) => ({ payload, summary: { title: "Nghỉ phép năm", subType: "annual", quantity: 1, unit: "day" } })),
    conditionFields: () => [{ key: "total_days", label: "Số ngày", kind: "number" }],
    conditionRecord: () => ({})
  };
  registry.register(handler as never);
  const service = new RequestsService(prisma as never, { contextFields: () => ({}) } as never, dataScope as never, engine as never, registry, { list: jest.fn().mockResolvedValue([]) } as never);
  return { service, prisma, tx, engine, handler, dataScope };
}

describe("RequestsService", () => {
  it("limits personal dashboard counts to the viewer's non-draft requests in the Vietnam year", async () => {
    const { service, prisma } = setup();

    await expect(service.dashboard(user("staff"), 2026)).resolves.toMatchObject({ box: "mine", year: 2026 });
    expect(prisma.request.groupBy).toHaveBeenCalledTimes(3);
    for (const [query] of prisma.request.groupBy.mock.calls) {
      expect(query.where).toMatchObject({
        requesterId: "staff",
        createdAt: {
          gte: new Date("2025-12-31T17:00:00.000Z"),
          lt: new Date("2026-12-31T17:00:00.000Z")
        }
      });
    }
    expect(prisma.request.groupBy.mock.calls.map(([query]) => query.where.status)).toEqual([
      { not: "draft" }, "approved", "approved"
    ]);
  });

  it("aggregates dashboard counts by department within the granted request scope", async () => {
    const { service, prisma } = setup({ grants: ["permission.requests.view"] });
    prisma.request.groupBy
      .mockResolvedValueOnce([{ type: "leave", status: "approved", _count: { _all: 3 } }])
      .mockResolvedValueOnce([{ title: "Nghỉ phép năm", _count: { _all: 3 } }])
      .mockResolvedValueOnce([
        { requesterId: "first", _count: { _all: 2 } },
        { requesterId: "second", _count: { _all: 1 } }
      ]);
    prisma.employee.findMany.mockResolvedValue([
      { id: "first", department: { id: "sales", name: "Bán hàng" } },
      { id: "second", department: { id: "sales", name: "Bán hàng" } }
    ]);

    await expect(service.dashboard(user("hr"), 2026)).resolves.toMatchObject({
      box: "all",
      year: 2026,
      byType: [{ type: "leave", status: "approved", count: 3 }],
      byLeaveType: [{ label: "Nghỉ phép năm", count: 3 }],
      byDepartment: [{ label: "Bán hàng", count: 3 }]
    });
    for (const [query] of prisma.request.groupBy.mock.calls) {
      expect(query.where).toMatchObject({ requester: { departmentId: { in: ["sales"] } } });
    }
  });

  it("returns an empty personal dashboard without querying requests for an account without a profile or grant", async () => {
    const { service, prisma } = setup();

    await expect(service.dashboard(user(null), 2026)).resolves.toMatchObject({
      box: "mine", year: 2026, byType: [], byLeaveType: [], byDepartment: []
    });
    expect(prisma.request.groupBy).not.toHaveBeenCalled();
  });

  it("counts each person once and includes leave spanning the reporting week and month", async () => {
    const { service, prisma } = setup();
    const now = jest.spyOn(Date, "now").mockReturnValue(new Date("2026-11-30T09:00:00.000Z").getTime());
    const leave = { type: "leave", subType: "unpaid", requesterId: "staff" };
    prisma.leaveType.findMany.mockResolvedValue([{ code: "unpaid" }]);
    prisma.request.findMany.mockResolvedValue([
      { ...leave, fromDate: new Date("2026-11-27"), toDate: new Date("2026-12-02") },
      { ...leave, fromDate: new Date("2026-11-30"), toDate: new Date("2026-11-30") },
      { ...leave, requesterId: "previous", subType: "annual", fromDate: new Date("2026-11-10"), toDate: null }
    ]);

    try {
      await expect(service.dashboard(user("staff"), 2026)).resolves.toMatchObject({
        metrics: { month: 11, weekStart: "2026-11-30", leaveMonth: 2, unpaidLeave: 1, leaveWeek: 1 }
      });
    } finally {
      now.mockRestore();
    }
  });

  it("creates a draft with a numbered code and the handler's summary", async () => {
    const { service, tx, engine } = setup();

    await service.create(user("staff"), { type: "leave", payload: { a: 1 }, followerIds: ["peer", "staff"] });

    expect(tx.request.create.mock.calls[0][0].data).toMatchObject({
      code: expect.stringMatching(/^NP-\d{4}-000042$/),
      status: "draft",
      title: "Nghỉ phép năm",
      subType: "annual",
      requesterId: "staff"
    });
    expect(tx.requestFollower.createMany.mock.calls[0][0].data).toEqual([{ requestId: "req-new", employeeId: "peer", source: "requester_choice" }]);
    expect(engine.submit).not.toHaveBeenCalled();
  });

  it("submits in the same transaction when asked", async () => {
    const { service, engine } = setup();

    await service.create(user("staff"), { type: "leave", payload: {}, submit: true });
    expect(engine.submit).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ id: "req-new" }), { employeeId: "staff", accountId: "acc-staff" });
  });

  it("refuses request types without a handler yet", async () => {
    const { service } = setup();
    await expect(service.create(user("staff"), { type: "overtime", payload: {} })).rejects.toThrow(BadRequestException);
  });

  it("needs an employee profile", async () => {
    const { service } = setup();
    await expect(service.create(user(null), { type: "leave", payload: {} })).rejects.toThrow(ForbiddenException);
  });

  it("lets only the requester edit, and only drafts or returned requests", async () => {
    const { service } = setup({ request: { status: "pending" } });
    await expect(service.update(user("peer"), "req-1", { payload: {} })).rejects.toThrow(ForbiddenException);
    await expect(service.update(user("staff"), "req-1", { payload: {} })).rejects.toThrow(ConflictException);
  });

  it("refuses an edit based on an old version", async () => {
    const { service } = setup();
    await expect(service.update(user("staff"), "req-1", { payload: {}, version: 7 })).rejects.toThrow(ConflictException);
  });

  it("hides someone else's request from an uninvolved colleague", async () => {
    const { service, prisma } = setup({ request: { status: "pending" } });
    prisma.request.findUnique.mockResolvedValue(stored({ status: "pending" }));
    await expect(service.detail(user("peer"), "req-1")).rejects.toThrow(NotFoundException);
  });

  it("shows a request to an assignee and to HR in scope", async () => {
    const assigned = setup({ request: { status: "pending" } });
    assigned.prisma.approvalAssignee.count.mockResolvedValue(1);
    await expect(assigned.service.detail(user("head"), "req-1")).resolves.toMatchObject({ code: "NP-2026-000001" });

    const hr = setup({ grants: ["permission.requests.view"], request: { status: "pending" } });
    await expect(hr.service.detail(user("hr"), "req-1")).resolves.toMatchObject({ permissions: { canEdit: false } });
  });

  it("keeps drafts private even from HR", async () => {
    const { service } = setup({ grants: ["permission.requests.view"] });
    await expect(service.detail(user("hr"), "req-1")).rejects.toThrow(NotFoundException);
  });

  it("lists the HR box only with permission, limited to the data scope", async () => {
    const without = setup();
    await expect(without.service.list(user("staff"), { box: "all" })).rejects.toThrow(ForbiddenException);

    const withGrant = setup({ grants: ["permission.requests.view"] });
    await withGrant.service.list(user("hr"), { box: "all" });
    expect(JSON.stringify(withGrant.prisma.request.findMany.mock.calls[0][0].where)).toContain("sales");
  });

  it("filters the approver box to open steps assigned to me", async () => {
    const { service, prisma } = setup();
    await service.list(user("head"), { box: "to_approve" });
    expect(prisma.request.findMany.mock.calls[0][0].where.AND[0]).toEqual({
      status: "pending",
      steps: { some: { status: "active", assignees: { some: { employeeId: "head", status: "pending" } } } }
    });
  });

  it("limits the department box to the viewer's own department and their granted scope", async () => {
    const without = setup();
    await expect(without.service.list(user("staff"), { box: "department" })).rejects.toThrow(ForbiddenException);

    const { service, prisma } = setup({ grants: ["permission.requests.view"] });
    await service.list(user("hr"), { box: "department" });
    expect(prisma.employee.findUnique).toHaveBeenCalledWith({ where: { id: "hr" }, select: { departmentId: true } });
    expect(prisma.request.findMany.mock.calls[0][0].where.AND).toEqual([
      { requester: { departmentId: { in: ["sales"] } } },
      { status: { not: "draft" } },
      { requester: { departmentId: "sales" } }
    ]);
  });

  it("filters by the Vietnam creation year while retaining the personal box and status", async () => {
    const { service, prisma } = setup();
    await service.list(user("staff"), { box: "mine", status: "draft", createdYear: 2026 });

    expect(prisma.request.findMany.mock.calls[0][0].where.AND).toEqual([
      { requesterId: "staff" },
      { status: "draft" },
      { createdAt: { gte: new Date("2025-12-31T17:00:00Z"), lt: new Date("2026-12-31T17:00:00Z") } }
    ]);
    expect(prisma.request.count).toHaveBeenCalledWith({ where: prisma.request.findMany.mock.calls[0][0].where });
  });

  it("reports progress only from the current round without confusing a finished step with the active step", async () => {
    const { service, prisma } = setup();
    prisma.request.findMany.mockResolvedValue([stored({
      round: 2,
      steps: [
        { id: "old", round: 1, status: "approved", assignees: [] },
        { id: "finished", round: 2, status: "approved", assignees: [] },
        { id: "next", round: 2, status: "active", name: "Duyệt cuối", assignees: [] }
      ],
      _count: { followers: 3 }
    })]);
    await expect(service.list(user("staff"), { box: "mine", progress: "1" })).resolves.toMatchObject({
      items: [{ currentStep: { id: "next" }, progress: { completed: 1, opened: 2, followers: 3 } }]
    });
  });

  it("gives an empty personal box to an account without a profile", async () => {
    const { service } = setup();
    await expect(service.list(user(null), { box: "mine" })).resolves.toMatchObject({ items: [], total: 0 });
  });

  it("passes HR's manage permission to the engine when cancelling", async () => {
    const { service, engine } = setup({ grants: ["permission.requests.manage"], request: { status: "approved" } });
    await service.cancel(user("hr"), "req-1", "Đi làm lại").catch(() => undefined);
    expect(engine.cancel).toHaveBeenCalledWith("req-1", expect.objectContaining({ employeeId: "hr" }), "Đi làm lại", true);
  });

  it("lists creatable types with their condition fields", () => {
    const { service } = setup();
    expect(service.types()).toEqual([{ type: "leave", label: "Đơn xin nghỉ", conditionFields: [{ key: "total_days", label: "Số ngày", kind: "number" }] }]);
  });
});

describe("Phase 3b — xử lý đơn", () => {
  it("xử lý từng bước độc lập và trả lý do cho bước thất bại", async () => {
    const { service, engine } = setup();
    engine.decide.mockRejectedValueOnce(new ForbiddenException("Không được giao bước này"));
    await expect(service.bulk(user("head"), {
      action: "approve", items: [{ stepId: "denied", version: 1 }, { stepId: "allowed", version: 2 }]
    })).resolves.toEqual([
      { stepId: "denied", ok: false, status: 403, reason: "Không được giao bước này" },
      { stepId: "allowed", ok: true, requestId: "req-1" }
    ]);
    expect(engine.decide).toHaveBeenLastCalledWith("allowed", { employeeId: "head", accountId: "acc-head" }, "approve", undefined, 2);
  });

  it("cho người theo dõi xem đơn và timeline nhưng không cấp quyền duyệt", async () => {
    const { service, prisma, engine } = setup({ request: { status: "pending" } });
    prisma.requestFollower.count.mockResolvedValue(1);
    Object.assign(prisma.approvalAction, { findMany: jest.fn().mockResolvedValue([]) });
    Object.assign(prisma, { requestComment: { findMany: jest.fn().mockResolvedValue([]) } });
    const follower = user("peer");
    await expect(service.detail(follower, "req-1")).resolves.toMatchObject({ permissions: { myStepId: null, canForward: false, canManageFollowers: false } });
    await expect(service.timeline(follower, "req-1")).resolves.toEqual([]);
    engine.decide.mockRejectedValueOnce(new ForbiddenException());
    await expect(service.decide(follower, "step-1", "approve")).rejects.toThrow(ForbiddenException);
    await expect(service.updateFollowers(follower, "req-1", { employeeIds: [], version: 1 })).rejects.toThrow(ForbiddenException);
  });

  it("chỉ thay phần người theo dõi do người tạo chọn và ghi audit", async () => {
    const { service, tx } = setup();
    await service.updateFollowers(user("staff"), "req-1", { employeeIds: ["peer"], version: 1 });
    expect(tx.requestFollower.deleteMany).toHaveBeenCalledWith({ where: { requestId: "req-1", source: "requester_choice", employeeId: { notIn: ["peer"] } } });
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "request.followers" }) }));
  });
});
