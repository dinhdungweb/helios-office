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
  labelIds: [],
  requester: { id: "staff", fullName: "Nhân viên", department: { id: "sales" } },
  steps: [],
  followers: [],
  ...overrides
});

function setup(options: { grants?: string[]; request?: Record<string, unknown> } = {}) {
  const request = stored(options.request);
  const tx = {
    adminSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    request: {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(async ({ data }) => ({ ...stored(), ...data, id: "req-new" })),
      findUnique: jest.fn().mockResolvedValue(request),
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn().mockResolvedValue({ count: 1 })
    },
    requestFollower: { createMany: jest.fn(), deleteMany: jest.fn() },
    requestComment: {
      create: jest.fn(({ data }) => ({ ...data, createdAt: new Date(), updatedAt: new Date() })),
      findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 })
    },
    storedFile: { create: jest.fn(), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), findMany: jest.fn().mockResolvedValue([]) },
    employee: { count: jest.fn(async ({ where }) => where.id.in.length), findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue({ fullName: "Người gửi", avatarUrl: null }) },
    approvalAction: { create: jest.fn(), count: jest.fn().mockResolvedValue(0) },
    auditLog: { create: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([{ value: BigInt(42) }])
  };
  const prisma = {
    ...tx,
    request: { ...tx.request, findMany: jest.fn().mockResolvedValue([]), count: jest.fn().mockResolvedValue(0) },
    approvalAssignee: { count: jest.fn().mockResolvedValue(0) },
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
  const storage = { bucket: "test", put: jest.fn().mockResolvedValue({ etag: "test" }) };
  const service = new RequestsService(prisma as never, { contextFields: () => ({}) } as never, dataScope as never, engine as never, registry, { list: jest.fn().mockResolvedValue([]) } as never, storage as never);
  return { service, prisma, tx, engine, handler, dataScope, storage };
}

describe("RequestsService", () => {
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

  it("refuses a request for days of a month whose requests are locked (Chốt đơn, AT-40)", async () => {
    const { service, tx, handler } = setup();
    Object.assign(handler, { affectedDates: () => ["2026-12-03"] });
    Object.assign(tx, { attendancePeriod: { findMany: jest.fn().mockResolvedValue([{ month: "2026-12" }]) } });

    await expect(service.create(user("staff"), { type: "leave", payload: {} })).rejects.toThrow("Đơn từ tháng 12/2026 đã chốt");
    expect(tx.request.create).not.toHaveBeenCalled();
  });

  it("refuses request types without a handler yet", async () => {
    const { service } = setup();
    await expect(service.create(user("staff"), { type: "overtime", payload: {} })).rejects.toThrow(BadRequestException);
  });

  it("needs an employee profile", async () => {
    const { service } = setup();
    await expect(service.create(user(null), { type: "leave", payload: {} })).rejects.toThrow(ForbiddenException);
  });

  it("labels requests in the manager's scope, with labels still in use (LV-40)", async () => {
    const { service, tx, prisma } = setup({ grants: ["permission.requests.manage"], request: { status: "pending", labelIds: ["old"] } });
    const label = (id: string, active = true) => ({ id, name: id, color: "#112233", active });
    tx.adminSetting.findUnique.mockResolvedValue({ payload: [label("hot"), label("old", false), label("off", false)] } as never);
    const update = jest.fn();
    Object.assign(tx.request, { update });
    await service.setLabels(user("hr"), "req-1", ["hot", "old", "hot"]);
    expect(update).toHaveBeenCalledWith({ where: { id: "req-1" }, data: { labelIds: ["hot", "old"] } });
    await expect(service.setLabels(user("hr"), "req-1", ["off"])).rejects.toThrow("ngừng sử dụng");
    prisma.employee.findUnique.mockResolvedValue({ departmentId: "outside" });
    await expect(service.setLabels(user("hr"), "req-1", ["hot"])).rejects.toThrow(NotFoundException);
    await expect(setup({ request: { status: "pending" } }).service.setLabels(user("peer"), "req-1", [])).rejects.toThrow(NotFoundException);
  });

  it("rejects a batch with even one employee outside the request manager's scope", async () => {
    const { service, tx, handler } = setup({ grants: ["permission.requests.manage"] });
    tx.employee.findMany.mockResolvedValue([{ id: "staff", code: "NV001" }]);

    await expect(service.createOnBehalf(user("hr"), { type: "leave", employeeIds: ["staff", "outside"], payload: {} })).rejects.toThrow(ForbiddenException);
    expect(tx.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { AND: expect.arrayContaining([{ departmentId: { in: ["sales"] } }]) } }));
    expect(handler.prepare).not.toHaveBeenCalled();
    expect(tx.request.create).not.toHaveBeenCalled();
  });

  it("keeps each employee as the requester and the manager as the audited actor", async () => {
    const { service, tx, handler, engine } = setup({ grants: ["permission.requests.manage"] });
    tx.employee.findMany.mockResolvedValue([{ id: "staff", code: "NV001" }, { id: "second", code: "NV002" }]);
    const result = await service.createOnBehalf(user("hr"), { type: "leave", employeeIds: ["staff", "second", "second"], payload: {}, submit: true });

    expect(result).toHaveLength(2);
    expect(handler.prepare).toHaveBeenCalledWith({}, expect.objectContaining({ requesterId: "staff", actorId: "hr" }));
    expect(handler.prepare).toHaveBeenCalledWith({}, expect.objectContaining({ requesterId: "second", actorId: "hr" }));
    expect(tx.approvalAction.create).toHaveBeenCalledWith({ data: expect.objectContaining({ actorId: "hr", data: { onBehalf: true, requesterId: "second" } }) });
    expect(engine.submit).toHaveBeenCalledTimes(2);
  });

  it("requires the current manage grant and the original creator when sending on behalf", async () => {
    const draft = stored();
    const withoutGrant = setup({ grants: ["permission.requests.view"] });
    await expect(withoutGrant.service.submitOnBehalf(user("hr"), [draft.id])).rejects.toThrow(ForbiddenException);
    const scoped = setup({ grants: ["permission.requests.manage"] });
    await expect(scoped.service.submitOnBehalf(user("hr"), [draft.id])).rejects.toThrow(ForbiddenException);
    expect(scoped.tx.request.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      actions: { some: { action: "create", actorId: "hr" } },
      requester: { departmentId: { in: ["sales"] } }
    }) }));
    expect(scoped.engine.submit).not.toHaveBeenCalled();
  });

  it("exposes sending a created draft only to its original manager within current scope", async () => {
    const { service, prisma } = setup({ grants: ["permission.requests.manage"] });
    const count = jest.fn().mockResolvedValue(1);
    Object.assign(prisma.approvalAction, { count });
    await expect(service.detail(user("hr"), "req-1")).resolves.toMatchObject({
      permissions: { canSubmit: false, canEdit: false, canSubmitOnBehalf: true }
    });
    expect(count).toHaveBeenCalledWith({ where: { requestId: "req-1", actorId: "hr", action: "create" } });
    count.mockResolvedValue(0);
    await expect(service.detail(user("hr"), "req-1")).resolves.toMatchObject({
      permissions: { canSubmitOnBehalf: false }
    });
  });

  it("does not expose sending a created draft outside scope or after submission", async () => {
    const { service, prisma } = setup({ grants: ["permission.requests.manage"] });
    const count = jest.fn().mockResolvedValue(1);
    Object.assign(prisma.approvalAction, { count });
    // A follower may read the draft but must still hold management scope to send it.
    prisma.requestFollower.count.mockResolvedValue(1);
    prisma.employee.findUnique.mockResolvedValue({ departmentId: "outside" });
    prisma.request.findUnique.mockResolvedValue(stored({ requester: { id: "staff", fullName: "Nhân viên", department: { id: "outside" } } }) as never);
    await expect(service.detail(user("hr"), "req-1")).resolves.toMatchObject({
      permissions: { canSubmitOnBehalf: false }
    });
    prisma.employee.findUnique.mockResolvedValue({ departmentId: "sales" });
    prisma.request.findUnique.mockResolvedValue(stored({ status: "pending" }));
    await expect(service.detail(user("hr"), "req-1")).resolves.toMatchObject({
      permissions: { canSubmitOnBehalf: false }
    });
  });

  it("preserves the requester send action and reuses the guarded on-behalf submission", async () => {
    const { service, prisma, tx, engine } = setup({ grants: ["permission.requests.manage"] });
    const count = jest.fn();
    Object.assign(prisma.approvalAction, { count });
    await expect(service.detail(user("staff"), "req-1")).resolves.toMatchObject({
      permissions: { canSubmit: true, canSubmitOnBehalf: false }
    });
    expect(count).not.toHaveBeenCalled();
    tx.request.findMany.mockResolvedValue([stored()]);
    await expect(service.submitOnBehalf(user("hr"), ["req-1"])).resolves.toEqual([
      { id: "req-1", code: "NP-2026-000001" }
    ]);
    expect(engine.submit).toHaveBeenCalledWith(tx, expect.objectContaining({ id: "req-1" }), {
      employeeId: "hr", accountId: "acc-hr"
    });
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

  it("exposes the saved workflow layout without its execution settings", async () => {
    const { service } = setup({ request: { status: "pending", workflowVersion: {
      workflow: { id: "flow", name: "Duyệt nghỉ phép" },
      version: 2,
      flowDefinition: {
        startNodePosition: { x: 30, y: 40 },
        nodes: [
          { id: "start", type: "start" },
          { id: "mail", type: "email", x: 230, y: 40, emailConfig: { content: "private mail", recipientId: "private ID" } }
        ],
        edges: [{ source: "start", target: "mail", branch: "default" }]
      }
    } } });

    const detail = await service.detail(user("staff"), "req-1");
    expect(JSON.parse(JSON.stringify(detail.workflowDiagram))).toEqual({
      nodes: [{ id: "start", type: "start", x: 30, y: 40 }, { id: "mail", type: "email", x: 230, y: 40 }],
      edges: [{ source: "start", target: "mail" }]
    });
  });

  it("lists the HR box only with permission, limited to the data scope", async () => {
    const without = setup();
    await expect(without.service.list(user("staff"), { box: "all" })).rejects.toThrow(ForbiddenException);

    const withGrant = setup({ grants: ["permission.requests.view"] });
    await withGrant.service.list(user("hr"), { box: "all" });
    expect(JSON.stringify(withGrant.prisma.request.findMany.mock.calls[0][0].where)).toContain("sales");
  });

  it("shows pending requests assigned to me by step or as a supreme approver", async () => {
    const { service, prisma } = setup();
    await service.list(user("head"), { box: "to_approve" });
    expect(prisma.request.findMany.mock.calls[0][0].where.AND[0]).toEqual({
      status: "pending",
      OR: [
        { steps: { some: { status: "active", assignees: { some: { employeeId: "head", status: "pending" } } } } },
        { supremeApproverIds: { has: "head" } }
      ]
    });
  });

  it("intersects the department box with existing permission scope and the local creation year", async () => {
    const { service, prisma } = setup({ grants: ["permission.requests.view"] });
    prisma.employee.findUnique.mockResolvedValue({ departmentId: "own-department" });
    await service.list(user("hr"), { box: "department", year: 2026, workspace: "1" });
    expect(prisma.request.findMany.mock.calls[0][0].where.AND).toEqual([
      { AND: [{ status: { not: "draft" }, requester: { departmentId: { in: ["sales"] } } }, { requester: { departmentId: "own-department" } }] },
      { createdAt: { gte: new Date("2025-12-31T17:00:00.000Z"), lt: new Date("2026-12-31T17:00:00.000Z") } }
    ]);
  });

  it("keeps organization-wide counts unavailable to an ordinary employee", async () => {
    const { service } = setup();
    await expect(service.list(user("staff"), { box: "department" })).rejects.toThrow(ForbiddenException);
    const list = await service.list(user("staff"), { box: "mine", workspace: "1" });
    expect(list).toMatchObject({ counts: { mine: 0, to_approve: 0, processed: 0, following: 0 } });
    expect(list).not.toHaveProperty("counts.all");
    expect(list).not.toHaveProperty("counts.department");
  });

  it("projects only approved reason fields into list rows", async () => {
    const { service, prisma } = setup();
    prisma.request.findMany.mockResolvedValue([
      stored({ payload: { leaveTypeName: "Nghỉ phép năm", reason: "Chi tiết", unrelated: "ẩn",
        days: [{ date: "2026-12-03" }, { date: "2026-12-01" }, { date: "2026-12-01" }, { date: "ẩn" }] } }),
      stored({ type: "profile_change", payload: { reason: "nhạy cảm", value: "ẩn" } })
    ]);
    const list = await service.list(user("staff"), { workspace: "rows" });
    expect(list.items.map(({ reason }) => reason)).toEqual(["Nghỉ phép năm", null]);
    expect(list.items[0].dates).toEqual(["2026-12-01", "2026-12-03"]);
    expect(list.items[0]).not.toHaveProperty("payload");
    expect(list).not.toHaveProperty("counts");
  });

  it("shows only the current approval opinion in the scoped declined workspace and its export", async () => {
    const { service, prisma } = setup({ grants: ["permission.requests.view"] });
    const approverOpinion = { reason: "Vui lòng bổ sung hồ sơ", stepId: "step-2" };
    const history = { actions: [approverOpinion], steps: [{ id: "step-2", round: 2, status: "rejected", assignees: [] }] };
    prisma.request.findMany.mockResolvedValue([
      stored({ ...history, status: "rejected", round: 2 }),
      stored({ ...history, status: "returned", round: 2 }),
      stored({ ...history, status: "rejected", round: 3 }),
      stored({ ...history, status: "cancelled", round: 2 })
    ]);
    const filters = { box: "all", statusGroup: "not_approved" } as const;

    for (const workspace of ["1", "rows"] as const) {
      const result = await service.list(user("hr"), { ...filters, workspace });
      expect(result.items.map((item) => item.approverOpinion)).toEqual([
        approverOpinion.reason, approverOpinion.reason, null, null
      ]);
      expect(prisma.request.findMany).toHaveBeenLastCalledWith(expect.objectContaining({
        include: expect.objectContaining({ actions: expect.objectContaining({
          where: { action: { in: ["reject", "auto_reject", "return"] } }, take: 1
        }) })
      }));
    }

    const all = await service.list(user("hr"), { box: "all", workspace: "1" });
    expect(all.items[0]).not.toHaveProperty("approverOpinion");
    expect(prisma.request.findMany.mock.lastCall?.[0].include.actions).toBe(false);
    await expect(setup().service.list(user("staff"), { ...filters, workspace: "1" })).rejects.toThrow(ForbiddenException);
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
    expect(engine.decide).toHaveBeenLastCalledWith("allowed", { employeeId: "head", accountId: "acc-head", session: user("head") }, "approve", undefined, 2);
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

describe("AT-26 scoped request closing",()=>{
 it("checks the requester and each actual date across calendar months before creating",async()=>{
  const {service,tx,handler}=setup();
  Object.assign(handler,{affectedDates:()=>["2026-11-26","2026-12-25"]});
  const period=jest.fn().mockResolvedValue({template:{name:"Kỳ 26–25"}});
  Object.assign(tx,{attendancePeriod:{findMany:jest.fn().mockResolvedValue([])},attendanceTemplatePeriod:{findFirst:period}});
  await expect(service.create(user("staff"),{type:"leave",payload:{}})).rejects.toThrow("Kỳ 26–25");
  expect(period).toHaveBeenCalledWith({where:{employeeIds:{has:"staff"},requestsLockedAt:{not:null},OR:[{from:{lte:new Date("2026-11-26")},to:{gte:new Date("2026-11-26")}},{from:{lte:new Date("2026-12-25")},to:{gte:new Date("2026-12-25")}}]},select:{template:{select:{name:true}}}});
  expect(tx.request.create).not.toHaveBeenCalled();
 });
 it("continues to allow requests outside closed memberships or dates",async()=>{
  const {service,tx,handler}=setup();
  Object.assign(handler,{affectedDates:()=>["2026-12-26"]});
  const period=jest.fn().mockResolvedValue(null);
  Object.assign(tx,{attendancePeriod:{findMany:jest.fn().mockResolvedValue([])},attendanceTemplatePeriod:{findFirst:period}});
  await service.create(user("staff"),{type:"leave",payload:{}});
  expect(tx.request.create).toHaveBeenCalled();
 });
 it("cannot move an existing locked request to an open date to bypass closing",async()=>{
  const {service,tx,handler}=setup({request:{payload:{day:"2026-12-25"}}});
  Object.assign(handler,{affectedDates:(request:{payload:{day:string}})=>[request.payload.day]});
  const period=jest.fn().mockResolvedValue({template:{name:"Kỳ đã chốt"}});
  Object.assign(tx,{attendancePeriod:{findMany:jest.fn().mockResolvedValue([])},attendanceTemplatePeriod:{findFirst:period}});
  await expect(service.update(user("staff"),"req-1",{payload:{day:"2026-12-26"}})).rejects.toThrow("đã chốt");
  expect(period.mock.calls[0][0].where.OR).toHaveLength(2);expect(tx.request.updateMany).not.toHaveBeenCalled();
 });
});

describe("LV-38 general request settings", () => {
  const day = (date: string) => new Date(`${date}T00:00:00.000Z`);
  function withRules(payload: object, request?: Record<string, unknown>, fromDate = "2020-01-10") {
    const context = setup({ request });
    context.tx.adminSetting.findUnique.mockResolvedValue({ payload });
    Object.assign(context.tx, { attendancePolicy: { findUnique: jest.fn().mockResolvedValue(null) } });
    context.handler.prepare.mockImplementation(async (value: unknown) => ({ payload: value, summary: { title: "Nghỉ", fromDate: day(fromDate) } }) as never);
    return context;
  }

  it("refuses a type that is turned off and one made too late", async () => {
    await expect(withRules({ types: { leave: { enabled: false } } }).service.create(user("staff"), { type: "leave", payload: {} })).rejects.toThrow("đang tắt");
    await expect(withRules({ types: { leave: { maxDays: 3 } } }).service.create(user("staff"), { type: "leave", payload: {} })).rejects.toThrow("muộn nhất");
  });

  it("asks for the description when sending, not when saving a draft", async () => {
    const { service, engine } = withRules({ types: { leave: { descriptionRequired: true } } });
    await service.create(user("staff"), { type: "leave", payload: {} });
    await expect(service.create(user("staff"), { type: "leave", payload: {}, submit: true })).rejects.toThrow("Hãy nhập mô tả");
    expect(engine.submit).not.toHaveBeenCalled();
    await service.create(user("staff"), { type: "leave", payload: { reason: "Việc nhà" }, submit: true });
    expect(engine.submit).toHaveBeenCalledTimes(1);
  });

  it("lets a returned request keep its dates unless late edits are blocked", async () => {
    const returned = { status: "returned", fromDate: day("2020-01-10") }, types = { leave: { maxDays: 3 } };
    await expect(withRules({ types }, returned).service.update(user("staff"), "req-1", { payload: {} })).resolves.toBeDefined();
    await expect(withRules({ types }, returned, "2020-01-11").service.update(user("staff"), "req-1", { payload: {} })).rejects.toThrow("muộn nhất");
    await expect(withRules({ types, blockLateEdit: true }, returned).service.update(user("staff"), "req-1", { payload: {} })).rejects.toThrow("muộn nhất");
    await expect(withRules({ types }, returned).service.submit(user("staff"), "req-1")).resolves.toBeDefined();
    await expect(withRules({ types }, { status: "draft", fromDate: day("2020-01-10") }).service.submit(user("staff"), "req-1")).rejects.toThrow("muộn nhất");
  });
});

describe("LV-07 · request discussion", () => {
  it("returns the committed content, author and configured rights without loading the timeline", async () => {
    const { service, tx } = setup({ request: { status: "pending" } });
    tx.adminSetting.findUnique.mockResolvedValue({ payload: { commentEditLimitHours: 2 } });
    const saved = await service.addComment(user("staff"), "req-1", "ignored", "<b>Đã gửi</b><script>bad()</script>");
    expect(saved).toMatchObject({
      requestId: "req-1", body: "Đã gửi", bodyHtml: "<b>Đã gửi</b>",
      author: { fullName: "Người gửi", avatarUrl: null }, attachments: [],
      canEdit: true, canDelete: true, editableUntil: new Date(saved.createdAt.getTime() + 7200000)
    });
    expect(tx.employee.findUnique).toHaveBeenCalledWith({
      where: { id: "staff" }, select: { fullName: true, avatarUrl: true }
    });
    expect(tx.storedFile.findMany).not.toHaveBeenCalled();
    expect(tx.requestComment.findMany).not.toHaveBeenCalled();
  });

  it("keeps replies on the same request and resolves a reply to the original thread", async () => {
    const { service, tx } = setup({ request: { status: "pending" } });
    tx.requestComment.findFirst.mockResolvedValue({ id: "child", parentId: "root" });
    const saved = await service.addComment(user("staff"), "req-1", "Đồng ý", undefined, [], "child");
    expect(saved).toMatchObject({ parentId: "root", authorId: "staff", requestId: "req-1" });
    expect(tx.requestComment.findFirst).toHaveBeenCalledTimes(2);
    expect(tx.requestComment.findFirst.mock.calls[1][0].where).toMatchObject({ id: "child", requestId: "req-1", deletedAt: null });
    expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({
      action: "request.comment.reply", afterValue: { parentId: "root", repliedToId: "child" }
    });
    tx.requestComment.findFirst.mockResolvedValue(null);
    await expect(service.addComment(user("staff"), "req-1", "reply", undefined, [], "foreign")).rejects.toThrow(NotFoundException);
    expect(tx.requestComment.create).toHaveBeenCalledTimes(1);
  });

  it.each([-1, 0, 1])("enforces the configured deadline on reads and writes at offset %i ms", async offset => {
    const { service, tx } = setup({ request: { status: "pending" } });
    const at = new Date("2027-01-02T00:00:00.000Z");
    const row = { id: "mine", authorId: "staff", createdAt: at, updatedAt: at };
    tx.requestComment.findFirst.mockResolvedValue(row);
    tx.requestComment.findMany.mockResolvedValue([row]);
    tx.adminSetting.findUnique.mockResolvedValue({ payload: { commentEditLimitHours: 2 } });
    const clock = jest.spyOn(Date, "now").mockReturnValue(at.getTime() + 7200000 + offset);
    try {
      const [comment] = await service.comments(user("staff"), "req-1");
      expect(comment).toMatchObject({ canEdit: offset < 0, canDelete: offset < 0 });
      const updatedAt = at.toISOString();
      const write = service.changeComment(user("staff"), "req-1", "mine", updatedAt,
        { updatedAt, bodyHtml: "<i>Mới</i><script>bad()</script>" });
      if (offset < 0) {
        await expect(write).resolves.toMatchObject({ id: "mine", recordId: "req-1", bodyHtml: "<i>Mới</i>", editedAt: expect.any(Date) });
        expect(tx.auditLog.create.mock.calls[0][0].data.action).toBe("request.comment.edit");
      } else {
        await expect(write).rejects.toThrow(ForbiddenException);
        expect(tx.requestComment.updateMany).not.toHaveBeenCalled();
      }
    } finally {
      clock.mockRestore();
    }
  });

  it("refuses a different author, a stale version and an approval that closes discussion while writing", async () => {
    const { service, tx } = setup({ request: { status: "pending" } });
    const at = new Date();
    const version = at.toISOString();
    const row = { id: "comment", authorId: "staff", createdAt: at, updatedAt: at };
    tx.requestComment.findFirst.mockResolvedValueOnce({ ...row, authorId: "other" }).mockResolvedValue(row);
    await expect(service.changeComment(user("staff"), "req-1", row.id, version)).rejects.toThrow(ForbiddenException);
    await expect(service.changeComment(user("staff"), "req-1", row.id, new Date(0).toISOString())).rejects.toThrow(ConflictException);
    tx.request.findUnique.mockResolvedValueOnce(stored({ status: "pending" })).mockResolvedValue(stored({
      status: "approved", workflowVersion: { settings: { allowDiscussionAfterApproved: false } }
    }));
    await expect(service.changeComment(user("staff"), "req-1", row.id, version)).rejects.toThrow(ForbiddenException);
    await expect(service.changeComment(user("staff"), "req-1", row.id, version,
      { updatedAt: version, body: "blocked" })).rejects.toThrow(ForbiddenException);
    expect(tx.requestComment.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  const upload = { originalname: "ảnh.png", size: 3, mimetype: "image/png", buffer: Buffer.from("png") } as Express.Multer.File;

  it("keeps legacy comments literal and derives text from safe, formatted markup", async () => {
    const { service } = setup({ request: { status: "pending" } });
    await expect(service.addComment(user("staff"), "req-1", "  <i>cũ</i>  ")).resolves.toMatchObject({
      body: "<i>cũ</i>", bodyHtml: null
    });
    const saved = await service.addComment(user("staff"), "req-1", "ignored",
      '<b>Đã xem</b><div><i>Đồng ý</i><script>bad()</script><a href="javascript:bad()" onclick="bad()">!</a></div>');
    expect(saved.body).toContain("Đồng ý!");
    expect(saved.bodyHtml).toContain("<b>Đã xem</b>");
    expect(saved.bodyHtml).not.toMatch(/script|onclick|bad/);
    await expect(service.addComment(user("staff"), "req-1", " ", "<div><br></div>")).rejects.toThrow(BadRequestException);
    await expect(service.addComment(user("staff"), "req-1", "a".repeat(5001))).rejects.toThrow(BadRequestException);
  });

  it("publishes a file-only discussion on an approved request without changing its submitted files", async () => {
    const { service, tx, storage } = setup({ request: { status: "approved" } });
    tx.storedFile.findMany.mockImplementation(async () => {
      const { id, ownerId, fileName, size } = tx.storedFile.create.mock.calls[0][0].data;
      return [{ id, ownerId, fileName, size }];
    });
    const created = await service.addComment(user("staff"), "req-1", "", undefined, [upload]);
    expect(storage.put).toHaveBeenCalledTimes(1);
    const staged = tx.storedFile.create.mock.calls[0][0].data;
    expect(staged).toMatchObject({ ownerType: "RequestComment", ownerId: created.id, purpose: "request_comment_attachment",
      fileName: "ảnh.png", status: "pending" });
    expect(staged.uploadedById).toBeUndefined();
    expect(tx.storedFile.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "ready", uploadedById: "acc-staff" } }));
    expect(tx.request.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create.mock.calls[0][0].data.afterValue).toMatchObject({ commentId: created.id, fileIds: [staged.id] });
    tx.requestComment.findMany.mockResolvedValue([created]);
    expect(created).toMatchObject({ attachments: [{ id: staged.id, fileName: "ảnh.png", size: 3 }] });
    const [comment] = await service.comments(user("staff"), "req-1");
    expect(comment.attachments).toEqual([{ id: staged.id, fileName: "ảnh.png", size: 3 }]);
    expect(tx.storedFile.findMany.mock.calls[0][0].where).toMatchObject({
      purpose: "request_comment_attachment", status: "ready", ownerId: { in: [created.id] }
    });
  });

  it("denies new comments for drafts, outsiders and workflows locked after approval before uploading anything", async () => {
    const { service, tx, storage } = setup({ request: { status: "approved", workflowVersion: { settings: { allowDiscussionAfterApproved: false } } } });
    await expect(service.addComment(user("staff"), "req-1", "test", undefined, [upload])).rejects.toThrow(ForbiddenException);
    await expect(service.addComment(user("other"), "req-1", "test", undefined, [upload])).rejects.toThrow(NotFoundException);
    await expect(setup().service.addComment(user("staff"), "req-1", "test")).rejects.toThrow(ForbiddenException);
    expect(storage.put).not.toHaveBeenCalled();
    expect(tx.requestComment.create).not.toHaveBeenCalled();
  });

  it("checks access to the parent request when reading a comment file, including removed followers", async () => {
    const { service, prisma } = setup();
    prisma.requestComment.findUnique.mockResolvedValue({ request: stored({ status: "approved" }) });
    await expect(service.canReadComment(user("staff"), "c")).resolves.toBe(true);
    prisma.requestFollower.count.mockResolvedValueOnce(1);
    await expect(service.canReadComment(user("peer"), "c")).resolves.toBe(true);
    await expect(service.canReadComment(user("peer"), "c")).resolves.toBe(false);
    prisma.requestComment.findUnique.mockResolvedValueOnce(null);
    await expect(service.canReadComment(user("staff"), "deleted")).resolves.toBe(false);
  });

  it("does not publish a file when the author loses access while uploading", async () => {
    const { service, tx, prisma, storage } = setup({ request: { status: "approved" } });
    prisma.requestFollower.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await expect(service.addComment(user("peer"), "req-1", "QA", undefined, [upload])).rejects.toThrow(NotFoundException);
    expect(storage.put).toHaveBeenCalledTimes(1);
    expect(tx.requestComment.create).not.toHaveBeenCalled();
    expect(tx.storedFile.updateMany).not.toHaveBeenCalled();
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });

  it("validates the entire selection before staging and leaves failed uploads unpublished", async () => {
    const { service, tx, storage } = setup({ request: { status: "pending" } });
    const send = (files: Express.Multer.File[]) => service.addComment(user("staff"), "req-1", "file", undefined, files);
    await expect(send([upload, { ...upload, mimetype: "text/html" }])).rejects.toThrow(BadRequestException);
    await expect(send([upload, { ...upload, size: 10 * 1024 * 1024 }])).rejects.toThrow(BadRequestException);
    await expect(send(Array(6).fill(upload))).rejects.toThrow(BadRequestException);
    expect(storage.put).not.toHaveBeenCalled();
    storage.put.mockRejectedValueOnce(new Error("storage unavailable"));
    await expect(send([upload])).rejects.toThrow("storage unavailable");
    expect(tx.requestComment.create).not.toHaveBeenCalled();
    expect(tx.storedFile.updateMany).not.toHaveBeenCalled();
  });
});
