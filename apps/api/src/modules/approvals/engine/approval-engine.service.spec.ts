import { BadRequestException, ConflictException, ForbiddenException } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { ApprovalEngineService } from "./approval-engine.service";
import type { OrgChart, OrgEmployee } from "./approvers";
import type { FlowDefinition } from "./flow";
import { RequestTypeRegistry } from "./request-types";

// In-memory stand-in for the Prisma calls the engine makes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely typed in-memory test double
type Row = Record<string, any>;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (condition && typeof condition === "object" && !Array.isArray(condition) && !(condition instanceof Date)) {
      if ("in" in condition) return condition.in.includes(row[key]);
      if ("not" in condition) return row[key] !== condition.not;
      return matches(row[key] ?? {}, condition);
    }
    return row[key] === condition;
  });
}

function fakePrisma() {
  let seq = 0;
  const id = (prefix: string) => `${prefix}-${++seq}`;
  const db = {
    requests: [] as Row[],
    workflows: [] as Row[],
    versions: [] as Row[],
    steps: [] as Row[],
    assignees: [] as Row[],
    actions: [] as Row[],
    followers: [] as Row[],
    periods: [] as Row[],
    audits: [] as Row[]
  };
  const apply = (row: Row, data: Row) => {
    for (const [key, value] of Object.entries(data)) {
      row[key] = value && typeof value === "object" && "increment" in value ? row[key] + value.increment : value;
    }
    return row;
  };
  const withAssignees = (step: Row) => ({ ...step, assignees: db.assignees.filter((item) => item.stepId === step.id) });

  const client: Row = {
    request: {
      findUnique: async ({ where }: Row) => db.requests.find((row) => row.id === where.id) ?? null,
      findUniqueOrThrow: async ({ where }: Row) => ({ ...db.requests.find((row) => row.id === where.id)! }),
      updateMany: async ({ where, data }: Row) => {
        const rows = db.requests.filter((row) => matches(row, where));
        rows.forEach((row) => apply(row, data));
        return { count: rows.length };
      }
    },
    approvalWorkflowDefinition: { findMany: async ({ where }: Row) => db.workflows.filter((row) => matches(row, where)) },
    approvalWorkflowVersion: {
      findUnique: async ({ where }: Row) =>
        db.versions.find((row) => row.workflowId === where.workflowId_version.workflowId && row.version === where.workflowId_version.version) ?? null
    },
    approvalAction: { create: async ({ data }: Row) => db.actions.push({ id: id("act"), ...data }) },
    approvalStep: {
      create: async ({ data }: Row) => {
        const { assignees, ...rest } = data;
        const step = { id: id("step"), status: "active", mode: "any", ...rest };
        db.steps.push(step);
        for (const assignee of assignees?.create ?? []) db.assignees.push({ id: id("asg"), stepId: step.id, status: "pending", ...assignee });
        return step;
      },
      findUnique: async ({ where }: Row) => {
        const step = db.steps.find((row) => row.id === where.id);
        if (!step) return null;
        const request = db.requests.find((row) => row.id === step.requestId)!;
        return { ...withAssignees(step), request: { ...request, workflowVersion: db.versions.find((row) => row.id === request.workflowVersionId) ?? null } };
      },
      findMany: async ({ where }: Row) => db.steps.filter((row) => matches(row, where)).map(withAssignees),
      update: async ({ where, data }: Row) => apply(db.steps.find((row) => row.id === where.id)!, data)
    },
    approvalAssignee: {
      create: async ({ data }: Row) => db.assignees.push({ id: id("asg"), status: "pending", ...data }),
      updateMany: async ({ where, data }: Row) => {
        const rows = db.assignees.filter((row) => matches(row, where));
        rows.forEach((row) => apply(row, data));
        return { count: rows.length };
      }
    },
    requestFollower: {
      updateMany: async ({ where, data }: Row) => db.followers.filter((row) => matches(row, where)).forEach((row) => apply(row, data)),
      createMany: async ({ data }: Row) => data.forEach((row: Row) => db.followers.some((item) => item.employeeId === row.employeeId && item.requestId === row.requestId) || db.followers.push(row)),
      findMany: async ({ where }: Row) => db.followers.filter((row) => matches(row, where))
    },
    attendancePeriod: { findMany: async ({ where }: Row) => db.periods.filter((row) => matches(row, where)) },
    auditLog: { create: async ({ data }: Row) => db.audits.push(data) }
  };
  client.$transaction = async (run: (tx: Row) => unknown) => run(client);
  return { client, db };
}

const person = (id: string, managerId: string | null, departmentId = "sales"): OrgEmployee => ({ id, managerId, departmentId, positionId: null, jobTitleId: null, active: true });

const org: OrgChart = {
  employees: new Map(
    [person("ceo", null, "hq"), person("head", "ceo"), person("staff", "head"), person("hr", "ceo", "hq"), person("peer", "head"), person("admin", "ceo", "hq")].map((item) => [item.id, item])
  ),
  departments: new Map([
    ["hq", { id: "hq", parentId: null, headId: "ceo", permissionStructure: "company" }],
    ["sales", { id: "sales", parentId: "hq", headId: "head", permissionStructure: "department" }]
  ])
};

const twoSteps: FlowDefinition = {
  nodes: [
    { id: "start", type: "start" },
    { id: "manager", type: "approval", approvalConfig: { name: "Quản lý", approverId: "automatic:direct_manager" } },
    { id: "hr", type: "approval", approvalConfig: { name: "HCNS", approverId: "hr", followerId: "peer" } },
    { id: "ok", type: "approved" }
  ],
  edges: [
    { source: "start", target: "manager" },
    { source: "manager", target: "hr" },
    { source: "hr", target: "ok" }
  ]
};

function setup(flow: FlowDefinition | null = twoSteps) {
  const { client, db } = fakePrisma();
  if (flow) {
    db.workflows.push({ id: "wf", objectType: "leave", subObject: "all", status: "active", updatedAt: new Date(), currentVersion: 1 });
    db.versions.push({ id: "wf-v1", workflowId: "wf", version: 1, flowDefinition: flow, settings: {} });
  }
  const handler = {
    type: "leave" as const,
    prepare: jest.fn(),
    conditionFields: () => [],
    conditionRecord: () => ({ total_days: 2 }),
    onSubmitted: jest.fn(),
    onWithdrawn: jest.fn(),
    onApproved: jest.fn(),
    onCancelledAfterApproval: jest.fn(),
    affectedDates: () => ["2026-12-01"]
  };
  const registry = new RequestTypeRegistry();
  registry.register(handler as never);
  const notifications = { notify: jest.fn().mockResolvedValue({ queued: true }) };
  const orgService = { orgChart: async () => org, delegations: async () => [], fallbackAdminIds: async () => ["admin"] };
  const engine = new ApprovalEngineService(client as never, { contextFields: () => ({}) } as never, notifications as never, registry, orgService as never);

  const draft: Request = {
    id: "req-1",
    code: "NP-2026-000001",
    type: "leave",
    subType: "annual",
    requesterId: "staff",
    status: "draft",
    title: "Nghỉ phép",
    payload: {},
    fromDate: new Date("2026-12-01T00:00:00.000Z"),
    toDate: new Date("2026-12-01T00:00:00.000Z"),
    quantity: null,
    unit: "day",
    workflowVersionId: null,
    labelIds: [],
    supremeApproverIds: [],
    usedDefaultWorkflow: false,
    needsAttention: false,
    round: 0,
    version: 1,
    submittedAt: null,
    decidedAt: null,
    cancelReason: null,
    createdAt: new Date(),
    updatedAt: new Date()
  };
  db.requests.push({ ...draft });

  const submit = async () => {
    const notices = await engine.submit(client as never, { ...db.requests[0] } as Request, { employeeId: "staff" });
    await engine.dispatch(notices);
    return notices;
  };
  const openStep = () => db.steps.find((step) => step.status === "active")!;
  const request = () => db.requests[0];
  return { client, engine, db, handler, notifications, submit, openStep, request };
}

describe("ApprovalEngineService", () => {
  it("opens a required non-forwardable colleague step before the regular shift-change flow", async () => {
    const { engine, db, submit, openStep, request } = setup();
    db.requests[0].type = "shift_change";
    db.requests[0].payload = { exchange: { employeeId: "peer", date: "2026-12-01" } };
    db.workflows[0].objectType = "shift_change";
    await submit();
    const confirmation = openStep();
    expect(confirmation.nodeId).toBe("shift-consent-req-1");
    expect(db.assignees.map((item) => item.employeeId)).toEqual(["peer"]);
    await expect(engine.forward(confirmation.id, { employeeId: "peer" }, "admin", request().version)).rejects.toThrow("không cho phép chuyển tiếp");
    await expect(engine.decide(confirmation.id, { employeeId: "admin" }, "approve")).rejects.toThrow(ForbiddenException);
    await engine.decide(confirmation.id, { employeeId: "peer" }, "approve");
    expect(openStep().nodeId).toBe("manager");
  });

  it("lets the configured supreme approver complete the whole request and closes outstanding steps", async () => {
    const { db, submit, engine, request, openStep, handler } = setup();
    db.versions[0].settings = { supremeApprovers: ["hr", "staff"] };
    await submit();

    expect(request().supremeApproverIds).toEqual(["hr"]);
    const original = openStep();
    await expect(engine.finalDecision(request().id, { employeeId: "admin" }, "approve", request().version))
      .rejects.toThrow(ForbiddenException);
    const version = request().version;
    await engine.finalDecision(request().id, { employeeId: "hr" }, "approve", version);

    expect(request()).toMatchObject({ status: "approved" });
    expect(original.status).toBe("skipped");
    expect(db.steps).toHaveLength(1);
    expect(db.assignees[0].status).toBe("superseded");
    expect(handler.onApproved).toHaveBeenCalledTimes(1);
    expect(db.actions.at(-1)).toMatchObject({ actorId: "hr", action: "supreme_approve", data: { skippedStepIds: [original.id] } });
    await expect(engine.finalDecision(request().id, { employeeId: "hr" }, "approve", version)).rejects.toThrow(ConflictException);
  });

  it("keeps normal period checks and requires a reason for a supreme refusal", async () => {
    const { db, submit, engine, request, openStep, handler } = setup();
    db.versions[0].settings = { supremeApprovers: ["hr"] };
    await submit();
    db.periods.push({ month: "2026-12", status: "locked" });
    const actor = { employeeId: "hr" };
    const id = request().id;
    const version = request().version;

    await expect(engine.finalDecision(id, actor, "approve", version)).rejects.toThrow(BadRequestException);
    await expect(engine.finalDecision(id, actor, "reject", version)).rejects.toThrow(BadRequestException);
    expect(openStep().status).toBe("active");
    await engine.finalDecision(id, actor, "reject", version, "  Không đúng chính sách  ");
    expect(request().status).toBe("rejected");
    expect(handler.onWithdrawn).toHaveBeenCalledTimes(1);
    expect(db.actions.at(-1)).toMatchObject({ action: "supreme_reject", reason: "Không đúng chính sách" });
  });

  it.each([
    ["leave", "group-v2"],
    ["overtime", "group-v2"],
    ["absence", null],
    ["payroll_cycle", null]
  ])("pins the shared version for %s only when it belongs to a selected request type", async (type, expectedVersion) => {
    const { db, submit, request } = setup(null);
    request().type = type;
    db.workflows.push({
      id: "group", objectType: "requests", subObject: "all", status: "active",
      currentVersion: 2, requestTypes: ["leave", "overtime"], updatedAt: new Date()
    });
    db.versions.push({ id: "group-v2", workflowId: "group", version: 2, flowDefinition: twoSteps, settings: {} });

    await submit();

    expect(request()).toMatchObject({ workflowVersionId: expectedVersion, usedDefaultWorkflow: expectedVersion === null });
  });

  it("submits to the matching workflow version and opens the first step", async () => {
    const { db, submit, openStep, request, handler, notifications } = setup();

    await submit();

    expect(request()).toMatchObject({ status: "pending", round: 1, workflowVersionId: "wf-v1", usedDefaultWorkflow: false });
    expect(openStep()).toMatchObject({ nodeId: "manager", name: "Quản lý", round: 1 });
    expect(db.assignees.map((item) => `${item.employeeId}:${item.resolvedFrom}`)).toEqual(["head:direct_manager"]);
    expect(handler.onSubmitted).toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ event: "approval.assigned", recipients: { employeeIds: ["head"] } }));
    expect(db.actions.map((item) => item.action)).toEqual(["submit"]);
  });

  it("uses the built-in manager workflow when none matches", async () => {
    const { submit, request, openStep } = setup(null);

    await submit();

    expect(request()).toMatchObject({ usedDefaultWorkflow: true, workflowVersionId: null });
    expect(openStep().nodeId).toBe("manager");
  });

  it("moves through the steps and approves in the same transaction", async () => {
    const { engine, submit, openStep, request, handler, db, notifications } = setup();
    await submit();

    await engine.decide(openStep().id, { employeeId: "head" }, "approve");
    expect(openStep()).toMatchObject({ nodeId: "hr" });
    expect(db.followers.map((item) => item.employeeId)).toEqual(["peer"]);

    await engine.decide(openStep().id, { employeeId: "hr" }, "approve");
    expect(request()).toMatchObject({ status: "approved" });
    expect(request().decidedAt).toBeInstanceOf(Date);
    expect(handler.onApproved).toHaveBeenCalledTimes(1);
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ event: "request.approved", recipients: { employeeIds: ["staff"] } }));
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ event: "request.approved", recipients: { employeeIds: ["peer"] } }));
  });

  it("refuses someone who is not an assignee", async () => {
    const { engine, submit, openStep } = setup();
    await submit();

    await expect(engine.decide(openStep().id, { employeeId: "peer" }, "approve")).rejects.toThrow(ForbiddenException);
  });

  it("lets only one of two concurrent approvers win", async () => {
    const { engine, submit, openStep, request } = setup();
    await submit();
    const stepId = openStep().id;
    const seenVersion = request().version;

    await engine.decide(stepId, { employeeId: "head" }, "approve", undefined, seenVersion);
    await expect(engine.decide(stepId, { employeeId: "head" }, "approve", undefined, seenVersion)).rejects.toThrow(ConflictException);
  });

  it("waits for everyone on an 'all' step", async () => {
    const flow: FlowDefinition = {
      nodes: [
        { id: "start", type: "start" },
        { id: "board", type: "approval", approvalConfig: { name: "Ban giám đốc", approverId: "ceo, hr", approvalMode: "all" } },
        { id: "ok", type: "approved" }
      ],
      edges: [
        { source: "start", target: "board" },
        { source: "board", target: "ok" }
      ]
    };
    const { engine, submit, openStep, request } = setup(flow);
    await submit();
    const stepId = openStep().id;

    await engine.decide(stepId, { employeeId: "ceo" }, "approve");
    expect(request().status).toBe("pending");
    await engine.decide(stepId, { employeeId: "hr" }, "approve");
    expect(request().status).toBe("approved");
  });

  it("closes an 'any' step on the first decision", async () => {
    const flow: FlowDefinition = {
      nodes: [
        { id: "start", type: "start" },
        { id: "board", type: "approval", approvalConfig: { name: "Ban giám đốc", approverId: "ceo, hr" } },
        { id: "ok", type: "approved" }
      ],
      edges: [
        { source: "start", target: "board" },
        { source: "board", target: "ok" }
      ]
    };
    const { engine, submit, openStep, request, db } = setup(flow);
    await submit();

    await engine.decide(openStep().id, { employeeId: "hr" }, "approve");
    expect(request().status).toBe("approved");
    expect(db.assignees.find((item) => item.employeeId === "ceo")?.status).toBe("superseded");
  });

  it("rejects with a reason and releases what the request held", async () => {
    const { engine, submit, openStep, request, handler, notifications } = setup();
    await submit();

    await expect(engine.decide(openStep().id, { employeeId: "head" }, "reject")).rejects.toThrow(BadRequestException);
    await engine.decide(openStep().id, { employeeId: "head" }, "reject", "Trùng lịch dự án");

    expect(request().status).toBe("rejected");
    expect(handler.onWithdrawn).toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ event: "request.rejected", body: "Trùng lịch dự án" }));
  });

  it("returns a request, which restarts from the first step when resubmitted", async () => {
    const { engine, submit, openStep, request, db } = setup();
    await submit();
    await engine.decide(openStep().id, { employeeId: "head" }, "approve");
    await engine.decide(openStep().id, { employeeId: "hr" }, "return", "Thiếu giấy tờ");
    expect(request().status).toBe("returned");

    await submit();
    expect(request()).toMatchObject({ status: "pending", round: 2 });
    expect(openStep()).toMatchObject({ nodeId: "manager", round: 2 });
    expect(db.actions.map((item) => item.action)).toContain("resubmit");
  });

  it("lets the requester withdraw an attendance request only before the first review of this round", async () => {
    const { engine, submit, openStep, request, handler } = setup();
    await submit();

    await expect(engine.recall("req-1", { employeeId: "peer" })).rejects.toThrow(ForbiddenException);
    await engine.recall("req-1", { employeeId: "staff" });
    expect(request().status).toBe("draft");
    expect(handler.onWithdrawn).toHaveBeenCalled();

    await submit();
    await engine.decide(openStep().id, { employeeId: "head" }, "approve");
    const flowAll = openStep();
    expect(flowAll.nodeId).toBe("hr");
    await expect(engine.recall("req-1", { employeeId: "staff" })).rejects.toThrow(ConflictException);
    await expect(engine.cancel("req-1", { employeeId: "staff" }, undefined, false)).rejects.toThrow(ConflictException);
    expect(request().status).toBe("pending");
    expect(openStep().id).toBe(flowAll.id);
    expect(handler.onWithdrawn).toHaveBeenCalledTimes(1);
  });

  it("reopens a pending or rejected request as a new round that starts from the first step", async () => {
    const { client, engine, db, submit, openStep, request } = setup();
    await submit();
    await expect(engine.reopen(client as never, "missing", { employeeId: "staff" }, "Sửa")).rejects.toThrow("Không tìm thấy");
    await engine.decide(openStep().id, { employeeId: "head" }, "approve");
    const stale = openStep().id;
    await engine.reopen(client as never, "req-1", { employeeId: "staff" }, "Sửa");
    expect(request().status).toBe("returned");
    await submit();
    expect(request()).toMatchObject({ status: "pending", round: 2 });
    expect(openStep().nodeId).toBe("manager");
    await expect(engine.decide(stale, { employeeId: "hr" }, "approve")).rejects.toThrow(ConflictException);

    await engine.decide(openStep().id, { employeeId: "head" }, "reject", "Sai ca");
    await engine.reopen(client as never, "req-1", { employeeId: "head" }, "Hoàn duyệt");
    await submit();
    expect(request()).toMatchObject({ status: "pending", round: 3, decidedAt: null });
    expect(db.steps.filter((step) => step.status === "active")).toHaveLength(1);

    request().status = "cancelled";
    await expect(engine.reopen(client as never, "req-1", { employeeId: "head" }, "Hoàn duyệt")).rejects.toThrow(ConflictException);
  });

  it("gives the requester their own step only for types that allow it", async () => {
    const own: FlowDefinition = {
      nodes: [{ id: "start", type: "start" }, { id: "self", type: "approval", approvalConfig: { name: "HR", approverId: "staff", selfApproval: "skip" } }, { id: "ok", type: "approved" }],
      edges: [{ source: "start", target: "self" }, { source: "self", target: "ok" }]
    };
    const usual = setup(own);
    await usual.submit();
    expect(usual.db.assignees.map(({ employeeId }) => employeeId)).not.toContain("staff");
    const allowed = setup(own);
    Object.assign(allowed.handler, { allowSelfApproval: true });
    await allowed.submit();
    expect(allowed.db.assignees.map(({ employeeId }) => employeeId)).toEqual(["staff"]);
    await allowed.engine.decide(allowed.openStep().id, { employeeId: "staff" }, "approve");
    expect(allowed.request().status).toBe("approved");
  });

  it("knows whether submitting would stop at a person", async () => {
    const waits = setup();
    await expect(waits.engine.waitsForApproval(waits.client as never, waits.request() as Request)).resolves.toBe(true);
    const straight = setup({
      nodes: [{ id: "start", type: "start" }, { id: "ok", type: "approved" }],
      edges: [{ source: "start", target: "ok" }]
    });
    await expect(straight.engine.waitsForApproval(straight.client as never, straight.request() as Request)).resolves.toBe(false);
    const none = setup(null);
    await expect(none.engine.waitsForApproval(none.client as never, none.request() as Request)).resolves.toBe(false);
  });

  it("rejects without a reason only for types that allow it", async () => {
    const { engine, submit, openStep, request, handler } = setup();
    await submit();
    await expect(engine.decide(openStep().id, { employeeId: "head" }, "reject")).rejects.toThrow("lý do từ chối");
    Object.assign(handler, { rejectWithoutReason: true });
    await expect(engine.decide(openStep().id, { employeeId: "head" }, "return")).rejects.toThrow("lý do trả lại");
    await engine.decide(openStep().id, { employeeId: "head" }, "reject");
    expect(request().status).toBe("rejected");
  });

  it("only lets HR cancel an approved request, with a reason, and undoes its effects", async () => {
    const { engine, submit, openStep, request, handler } = setup();
    await submit();
    await engine.decide(openStep().id, { employeeId: "head" }, "approve");
    await engine.decide(openStep().id, { employeeId: "hr" }, "approve");

    await expect(engine.cancel("req-1", { employeeId: "staff" }, "Đổi kế hoạch", false)).rejects.toThrow(ForbiddenException);
    await expect(engine.cancel("req-1", { employeeId: "hr" }, "", true)).rejects.toThrow(BadRequestException);
    await engine.cancel("req-1", { employeeId: "hr" }, "Nhân viên đi làm lại", true);

    expect(request()).toMatchObject({ status: "cancelled", cancelReason: "Nhân viên đi làm lại" });
    expect(handler.onCancelledAfterApproval).toHaveBeenCalled();
  });

  it("will not approve into a locked attendance month", async () => {
    const { engine, submit, openStep, request, db } = setup();
    await submit();
    await engine.decide(openStep().id, { employeeId: "head" }, "approve");
    db.periods.push({ month: "2026-12", status: "locked" });

    await expect(engine.decide(openStep().id, { employeeId: "hr" }, "approve")).rejects.toThrow("2026-12");
    expect(request().status).toBe("pending");
  });

  it("records an error when nobody at all can approve a step", async () => {
    const flow: FlowDefinition = {
      nodes: [
        { id: "start", type: "start" },
        { id: "nobody", type: "approval", approvalConfig: { name: "Phòng trống", approverId: "department:missing" } },
        { id: "ok", type: "approved" }
      ],
      edges: [
        { source: "start", target: "nobody" },
        { source: "nobody", target: "ok" }
      ]
    };
    const { submit, db, request, engine } = setup(flow);
    (engine as unknown as { org: { fallbackAdminIds: () => Promise<string[]> } }).org.fallbackAdminIds = async () => [];
    await submit();

    expect(request()).toMatchObject({ status: "pending", needsAttention: true });
    expect(db.actions.find((item) => item.action === "error")?.reason).toContain("Không tìm được người duyệt");
  });

  it("skips a step that would go to the requester and flags admin fallbacks", async () => {
    const flow: FlowDefinition = {
      nodes: [
        { id: "start", type: "start" },
        { id: "self", type: "approval", approvalConfig: { name: "Tự duyệt", approverId: "staff" } },
        { id: "nobody", type: "approval", approvalConfig: { name: "Phòng trống", approverId: "department:missing" } },
        { id: "ok", type: "approved" }
      ],
      edges: [
        { source: "start", target: "self" },
        { source: "self", target: "nobody" },
        { source: "nobody", target: "ok" }
      ]
    };
    const { submit, db, request, openStep } = setup(flow);
    await submit();

    expect(db.steps.map((step) => `${step.nodeId}:${step.status}`)).toEqual(["self:skipped", "nobody:active"]);
    expect(db.assignees.map((item) => `${item.employeeId}:${item.resolvedFrom}`)).toEqual(["admin:fallback_admin"]);
    expect(request().needsAttention).toBe(true);
    expect(openStep().nodeId).toBe("nobody");
  });
});

describe("Chuyển tiếp bước duyệt", () => {
  it("đổi người xử lý, tăng version, ghi timeline và audit", async () => {
    const { engine, db, submit, openStep, request, notifications } = setup();
    await submit();
    const stepId = openStep().id;
    const version = request().version;
    await engine.forward(stepId, { employeeId: "head" }, "peer", version);
    expect(request().version).toBe(version + 1);
    expect(db.assignees).toEqual(expect.arrayContaining([
      expect.objectContaining({ employeeId: "head", status: "forwarded" }),
      expect.objectContaining({ employeeId: "peer", status: "pending", resolvedFrom: "forward" })
    ]));
    expect(db.actions).toContainEqual(expect.objectContaining({ action: "forward", data: { forwardedFrom: "head", forwardedTo: "peer" } }));
    expect(db.audits).toContainEqual(expect.objectContaining({ action: "request.forward" }));
    expect(notifications.notify).toHaveBeenLastCalledWith(expect.objectContaining({ recipients: { employeeIds: ["peer"] } }));
    await expect(engine.decide(stepId, { employeeId: "head" }, "approve")).rejects.toThrow(ForbiddenException);
    await expect(engine.decide(stepId, { employeeId: "peer" }, "approve")).resolves.toMatchObject({ status: "pending" });
  });

  it("từ chối người không được giao", async () => {
    const { engine, submit, openStep, request } = setup();
    await submit();
    await expect(engine.forward(openStep().id, { employeeId: "peer" }, "hr", request().version)).rejects.toThrow(ForbiddenException);
  });

  it.each(["head", "staff"])("từ chối chuyển tiếp cho %s", async (employeeId) => {
    const { engine, submit, openStep, request } = setup();
    await submit();
    await expect(engine.forward(openStep().id, { employeeId: "head" }, employeeId, request().version)).rejects.toThrow(BadRequestException);
  });

  it("từ chối phiên bản cũ và bước đã đóng", async () => {
    const { engine, submit, openStep, request } = setup();
    await submit();
    const stepId = openStep().id;
    await expect(engine.forward(stepId, { employeeId: "head" }, "peer", 1)).rejects.toThrow(ConflictException);
    await engine.decide(stepId, { employeeId: "head" }, "approve");
    await expect(engine.forward(stepId, { employeeId: "head" }, "peer", request().version)).rejects.toThrow(ConflictException);
  });
});

describe("Thông báo cho người theo dõi", () => {
  it("applies final recording in the approved payload, with the same completion hint as the workflow",async()=>{
    const {engine,submit,handler,openStep,request,db}=setup();
    const prepareApproval=jest.fn(async()=>({recording:"reviewed"}));Object.assign(handler,{prepareApproval});
    await submit();expect(await engine.canCompleteStep(openStep().id,{employeeId:"head"})).toBe(false);
    expect(await engine.canCompleteStep(openStep().id,{employeeId:"peer"})).toBe(false);
    await engine.decide(openStep().id,{employeeId:"head"},"approve");
    expect(prepareApproval).not.toHaveBeenCalled();
    expect(await engine.canCompleteStep(openStep().id,{employeeId:"hr"})).toBe(true);
    await engine.decide(openStep().id,{employeeId:"hr"},"approve",undefined,request().version,{overtime:[]});
    expect(request()).toMatchObject({status:"approved",payload:{recording:"reviewed"}});
    expect(handler.onApproved).toHaveBeenCalledWith(expect.objectContaining({payload:{recording:"reviewed"}}),expect.anything());
    expect(db.audits.some(row=>row.action === "request.approval_recording")).toBe(true);
  });

  it.each(["early","unversioned","reject"])("rejects recording overrides on %s decisions",async kind=>{
    const {engine,submit,handler,openStep,request}=setup();
    const prepareApproval=jest.fn();Object.assign(handler,{prepareApproval});await submit();
    await expect(engine.decide(openStep().id,{employeeId:"head"},kind === "reject"?"reject":"approve","note",kind === "unversioned"?undefined:request().version,{overtime:[]})).rejects.toThrow(BadRequestException);
    expect(prepareApproval).not.toHaveBeenCalled();expect(handler.onApproved).not.toHaveBeenCalled();
  });

  it("shows recording only to the last outstanding approver of an all step",async()=>{
    const flow:FlowDefinition={nodes:[{id:"start",type:"start"},{id:"board",type:"approval",approvalConfig:{name:"Board",approverId:"ceo, hr",approvalMode:"all"}},{id:"ok",type:"approved"}],edges:[{source:"start",target:"board"},{source:"board",target:"ok"}]};
    const {engine,submit,openStep}=setup(flow);await submit();const id=openStep().id;
    expect(await engine.canCompleteStep(id,{employeeId:"ceo"})).toBe(false);
    await engine.decide(id,{employeeId:"ceo"},"approve");
    expect(await engine.canCompleteStep(id,{employeeId:"hr"})).toBe(true);
  });

  it("gửi thông báo khi gửi, rút và hủy đơn", async () => {
    const { engine, db, submit, notifications } = setup();
    db.followers.push({ requestId: "req-1", employeeId: "peer", source: "requester_choice" });
    const owner = { employeeId: "staff" };
    await submit();
    await engine.recall("req-1", owner);
    await engine.cancel("req-1", owner, undefined, false);
    for (const event of ["request.submitted", "request.recalled", "request.cancelled"]) {
      expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ event, recipients: { employeeIds: ["peer"] } }));
    }
  });
});
