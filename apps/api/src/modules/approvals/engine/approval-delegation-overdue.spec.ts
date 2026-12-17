import type { Request } from "@prisma/client";
import { delegationState, delegationsOverlap } from "../../delegations/delegations.service";
import { ApprovalDelegationService } from "./approval-delegations.service";
import { ApprovalEngineService } from "./approval-engine.service";
import { ApprovalOverdueService, overdueActionOf } from "./approval-overdue.service";
import type { OrgChart, OrgEmployee } from "./approvers";
import { companyDay } from "./company-day";
import type { FlowDefinition } from "./flow";
import { RequestTypeRegistry } from "./request-types";

// Phase 3b task 11: delegation (AU-21 / AP-22) and overdue handling (AP-21).
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely typed in-memory test double
type Row = Record<string, any>;

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, condition]) => {
    if (key === "step" || key === "request") return true;
    if (condition && typeof condition === "object" && !Array.isArray(condition) && !(condition instanceof Date)) {
      if ("in" in condition) return condition.in.includes(row[key]);
      if ("not" in condition) return row[key] !== condition.not;
      if ("lte" in condition || "gt" in condition) return (!condition.lte || row[key] <= condition.lte) && (!condition.gt || row[key] > condition.gt);
      return matches(row[key] ?? {}, condition);
    }
    return row[key] === condition;
  });
}

function fakePrisma() {
  let seq = 0;
  const id = (prefix: string) => `${prefix}-${++seq}`;
  const db = { requests: [] as Row[], versions: [] as Row[], steps: [] as Row[], assignees: [] as Row[], actions: [] as Row[], followers: [] as Row[], audits: [] as Row[], delegations: [] as Row[] };
  const apply = (row: Row, data: Row) => {
    for (const [key, value] of Object.entries(data)) row[key] = value && typeof value === "object" && "increment" in value ? row[key] + value.increment : value;
    return row;
  };
  const stepWith = (step: Row) => {
    const request = db.requests.find((row) => row.id === step.requestId)!;
    return { ...step, assignees: db.assignees.filter((item) => item.stepId === step.id), request: { ...request, workflowVersion: db.versions.find((row) => row.id === request.workflowVersionId) ?? null } };
  };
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
    approvalAction: { create: async ({ data }: Row) => db.actions.push({ id: id("act"), ...data }) },
    approvalStep: {
      create: async ({ data }: Row) => {
        const { assignees, ...rest } = data;
        const step = { id: id("step"), status: "active", mode: "any", overdueHandledAt: null, overdueRemindedAt: null, preDueRemindedAt: null, ...rest };
        db.steps.push(step);
        for (const assignee of assignees?.create ?? []) db.assignees.push({ id: id("asg"), stepId: step.id, status: "pending", ...assignee });
        return step;
      },
      findUnique: async ({ where }: Row) => {
        const step = db.steps.find((row) => row.id === where.id);
        return step ? stepWith(step) : null;
      },
      findUniqueOrThrow: async ({ where }: Row) => stepWith(db.steps.find((row) => row.id === where.id)!),
      updateMany: async ({ where, data }: Row) => {
        const rows = db.steps.filter((row) => matches(row, where));
        rows.forEach((row) => apply(row, data));
        return { count: rows.length };
      },
      update: async ({ where, data }: Row) => apply(db.steps.find((row) => row.id === where.id)!, data)
    },
    approvalAssignee: {
      findMany: async ({ where }: Row) =>
        db.assignees
          .filter((row) => matches(row, where))
          .filter((row) => !where.step || (db.steps.find((step) => step.id === row.stepId)?.status === "active" && db.requests.find((request) => request.id === db.steps.find((step) => step.id === row.stepId)?.requestId)?.status === "pending"))
          .map((row) => ({ ...row, step: { id: row.stepId, requestId: db.steps.find((step) => step.id === row.stepId)!.requestId } })),
      createMany: async ({ data }: Row) => data.forEach((row: Row) => db.assignees.push({ id: id("asg"), status: "pending", ...row })),
      updateMany: async ({ where, data }: Row) => {
        const rows = db.assignees.filter((row) => matches(row, where));
        rows.forEach((row) => apply(row, data));
        return { count: rows.length };
      }
    },
    approvalDelegation: { findMany: async () => db.delegations },
    requestFollower: { findMany: async ({ where }: Row) => db.followers.filter((row) => matches(row, where)), createMany: async () => undefined },
    attendancePeriod: { findMany: async () => [] },
    auditLog: { create: async ({ data }: Row) => db.audits.push(data) }
  };
  client.$transaction = async (run: (tx: Row) => unknown) => run(client);
  return { client, db };
}

const person = (id: string, managerId: string | null, departmentId = "sales"): OrgEmployee => ({ id, managerId, departmentId, positionId: null, jobTitleId: null, active: true });
const org: OrgChart = {
  employees: new Map([person("ceo", null, "hq"), person("head", "ceo"), person("staff", "head"), person("hr", "ceo", "hq"), person("deputy", "head"), person("backup", "ceo", "hq")].map((item) => [item.id, item])),
  departments: new Map([
    ["hq", { id: "hq", parentId: null, headId: "ceo", permissionStructure: "company" }],
    ["sales", { id: "sales", parentId: "hq", headId: "head", permissionStructure: "department" }]
  ])
};

const flow = (approval: Row): FlowDefinition => ({
  nodes: [
    { id: "start", type: "start" },
    { id: "check", type: "approval", approvalConfig: { name: "Duyệt", approverId: "head", ...approval } },
    { id: "ok", type: "approved" }
  ],
  edges: [
    { source: "start", target: "check" },
    { source: "check", target: "ok" }
  ]
});

function setup(options: { approval?: Row; delegations?: Row[]; settings?: Row } = {}) {
  const { client, db } = fakePrisma();
  db.versions.push({ id: "v1", workflowId: "wf", version: 1, flowDefinition: flow(options.approval ?? {}), settings: options.settings ?? {} });
  const handler = { type: "leave" as const, prepare: jest.fn(), conditionFields: () => [], conditionRecord: () => ({}), onWithdrawn: jest.fn(), onApproved: jest.fn() };
  const registry = new RequestTypeRegistry();
  registry.register(handler as never);
  const notifications = { notify: jest.fn().mockResolvedValue({ queued: true }) };
  const orgService = { orgChart: async () => org, delegations: async () => options.delegations ?? [], fallbackAdminIds: async () => [] };
  const engine = new ApprovalEngineService(client as never, { contextFields: () => ({}) } as never, notifications as never, registry, orgService as never);
  const delegationService = new ApprovalDelegationService(client as never, engine);

  db.requests.push({ id: "req-1", code: "NP-2026-000001", type: "leave", subType: null, requesterId: "staff", status: "pending", title: "Nghỉ phép", payload: {}, workflowVersionId: "v1", round: 1, version: 1, needsAttention: false, createdAt: new Date(), fromDate: null, toDate: null, quantity: null });
  // Opens the step the way the engine does after submit.
  const open = async () => {
    const notices = await (engine as never as { advance: (...args: unknown[]) => Promise<unknown[]> }).advance(client, { ...db.requests[0] } as Request, flow(options.approval ?? {}), "start", { employeeId: "staff" }, null);
    await engine.dispatch(notices as never);
    return db.steps.find((step) => step.status === "active")!;
  };
  return { db, engine, handler, notifications, delegationService, client, open };
}

describe("delegation in effect when a step opens (AP-22)", () => {
  it("adds the delegate next to the approver, and either decision closes an 'any' step", async () => {
    const { db, engine, open } = setup({ delegations: [{ delegatorId: "head", delegateId: "deputy", requestTypes: [] }] });
    const step = await open();
    expect(db.assignees.map((item) => `${item.employeeId}:${item.resolvedFrom}:${item.onBehalfOfId ?? ""}`)).toEqual(["head:employee:", "deputy:delegation:head"]);

    await engine.decide(step.id, { employeeId: "deputy" }, "approve");
    expect(db.requests[0].status).toBe("approved");
    expect(db.actions.find((item) => item.action === "approve")).toMatchObject({ actorId: "deputy", data: { onBehalfOfId: "head" } });
  });

  it("counts the delegate's approval for the person they replace on an 'all' step", async () => {
    const { db, engine, open } = setup({ approval: { approverId: "head,hr", approvalMode: "all" }, delegations: [{ delegatorId: "head", delegateId: "deputy", requestTypes: [] }] });
    const step = await open();

    await engine.decide(step.id, { employeeId: "deputy" }, "approve");
    expect(db.requests[0].status).toBe("pending");
    expect(db.assignees.find((item) => item.employeeId === "head")!.status).toBe("superseded");

    await engine.decide(step.id, { employeeId: "hr" }, "approve");
    expect(db.requests[0].status).toBe("approved");
  });

  it("ignores a delegation limited to other request types", async () => {
    const { db, open } = setup({ delegations: [{ delegatorId: "head", delegateId: "deputy", requestTypes: ["overtime"] }] });
    await open();
    expect(db.assignees.map((item) => item.employeeId)).toEqual(["head"]);
  });
});

describe("ApprovalDelegationService (AU-21)", () => {
  it("brings a new delegate onto steps already open, once, and takes them off again", async () => {
    const { db, delegationService, client, open } = setup();
    await open();
    const delegation = { id: "d1", delegatorId: "head", delegateId: "deputy", requestTypes: [] };

    const notices = await delegationService.apply(client as never, delegation);
    expect(notices).toEqual([expect.objectContaining({ event: "approval.assigned", employeeIds: ["deputy"] })]);
    expect(await delegationService.apply(client as never, delegation)).toEqual([]);
    expect(db.assignees.filter((item) => item.employeeId === "deputy")).toHaveLength(1);
    expect(db.actions.find((item) => item.action === "delegate")).toMatchObject({ actorType: "system" });

    expect(await delegationService.pull(client as never, delegation)).toBe(1);
    expect(db.assignees.find((item) => item.employeeId === "deputy")!.status).toBe("cancelled");
  });

  it("never makes the requester an approver of their own request", async () => {
    const { db, delegationService, client, open } = setup();
    await open();
    await delegationService.apply(client as never, { id: "d2", delegatorId: "head", delegateId: "staff", requestTypes: [] });
    expect(db.assignees.map((item) => item.employeeId)).toEqual(["head"]);
  });
});

describe("delegation rules", () => {
  it("overlaps when periods meet and the types share one (empty = all)", () => {
    const base = { fromDate: "2026-12-01", toDate: "2026-12-05", requestTypes: [] as string[] };
    expect(delegationsOverlap(base, { fromDate: "2026-12-05", toDate: "2026-12-09", requestTypes: ["leave"] })).toBe(true);
    expect(delegationsOverlap(base, { fromDate: "2026-12-06", toDate: "2026-12-09", requestTypes: [] })).toBe(false);
    expect(delegationsOverlap({ ...base, requestTypes: ["leave"] }, { ...base, requestTypes: ["overtime"] })).toBe(false);
  });

  it("reads upcoming / in effect / expired from the dates, and the status otherwise", () => {
    const row = (from: string, to: string, status = "active") => ({ status, fromDate: new Date(`${from}T00:00:00Z`), toDate: new Date(`${to}T00:00:00Z`) });
    expect(delegationState(row("2026-12-02", "2026-12-04"), "2026-12-01")).toBe("upcoming");
    expect(delegationState(row("2026-12-01", "2026-12-04"), "2026-12-04")).toBe("in_effect");
    expect(delegationState(row("2026-11-01", "2026-11-04"), "2026-12-01")).toBe("expired");
    expect(delegationState(row("2026-12-01", "2026-12-04", "ended"), "2026-12-02")).toBe("ended");
  });

  it("dates delegations by the Vietnam calendar, not UTC", () => {
    expect(companyDay(new Date("2026-11-30T18:30:00Z")).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });
});

describe("overdue steps (AP-21)", () => {
  it("takes the node's overdue action, else the workflow's", () => {
    expect(overdueActionOf("auto_approve", "auto_reject")).toBe("auto_approve");
    expect(overdueActionOf("none", "auto_reject")).toBe("auto_reject");
    expect(overdueActionOf(undefined, "bogus")).toBe("none");
  });

  it("approves an overdue step as the system, once", async () => {
    const { db, engine, handler, open, client } = setup({ approval: { deadlineHours: "1", overdueAction: "auto_approve" } });
    const step = await open();
    const overdue = new ApprovalOverdueService(fakeOverdueClient(db, client) as never, engine, { applyActive: async () => ({ delegations: 0, stepsAdded: 0 }) } as never);

    const later = new Date(step.dueAt.getTime() + 60_000);
    expect(await overdue.tick(later)).toMatchObject({ autoApproved: 1 });
    expect(db.requests[0].status).toBe("approved");
    expect(handler.onApproved).toHaveBeenCalled();
    expect(db.actions.find((item) => item.action === "auto_approve")).toMatchObject({ actorType: "system" });
    expect(db.audits.find((item) => item.action === "request.auto_approve")).toMatchObject({ actorId: null });
    expect(await engine.systemDecide(step.id, "approve", "again")).toBe(false);
  });

  it("rejects as the system when the workflow says so", async () => {
    const { db, engine, handler, open, client } = setup({ approval: { deadlineMinutes: "30" }, settings: { overdueAction: "auto_reject" } });
    const step = await open();
    const overdue = new ApprovalOverdueService(fakeOverdueClient(db, client) as never, engine, { applyActive: async () => ({ delegations: 0, stepsAdded: 0 }) } as never);

    expect(await overdue.tick(new Date(step.dueAt.getTime() + 1))).toMatchObject({ autoRejected: 1 });
    expect(db.requests[0].status).toBe("rejected");
    expect(handler.onWithdrawn).toHaveBeenCalled();
  });

  it("rejects what is still pending some days after its dates are locked (LV-40)", async () => {
    const DAY = 24 * 3600_000;
    const run = async (lock: Parameters<typeof fakeOverdueClient>[2], after: number) => {
      const { db, engine, handler, open, client } = setup();
      Object.assign(handler, { affectedDates: () => ["2026-11-30", "2026-12-01"] });
      await open();
      db.steps[0].overdueHandledAt = new Date();
      const overdue = new ApprovalOverdueService(fakeOverdueClient(db, client, lock) as never, engine, { applyActive: async () => ({ delegations: 0, stepsAdded: 0 }) } as never);
      const { closedAfterLock } = await overdue.tick(new Date(locked.getTime() + after));
      return [closedAfterLock, db.requests[0].status];
    };
    const locked = new Date("2027-01-05T00:00:00Z");
    const months = [{ month: "2026-11", requestsLockedAt: new Date("2026-12-05T00:00:00Z") }, { month: "2026-12", requestsLockedAt: locked }];
    const rules = { autoReject: { days: 3, overrides: [] } };
    expect(await run({ rules, months }, 3 * DAY - 1)).toEqual([0, "pending"]);
    expect(await run({ rules, months }, 3 * DAY)).toEqual([1, "rejected"]);
    expect(await run({ rules, months: months.slice(0, 1) }, 30 * DAY)).toEqual([0, "pending"]);
    const template = (employeeIds: string[]) => [{ employeeIds, from: new Date("2026-11-26"), to: new Date("2026-12-25"), requestsLockedAt: locked }];
    expect(await run({ rules, templates: template(["staff"]) }, 3 * DAY)).toEqual([1, "rejected"]);
    expect(await run({ rules, templates: template(["other"]) }, 3 * DAY)).toEqual([0, "pending"]);
    // "Không giới hạn" for one type wins over the general number of days.
    expect(await run({ rules: { autoReject: { days: 1, overrides: [{ types: ["leave"], days: null }] } }, months }, 30 * DAY)).toEqual([0, "pending"]);
    expect(await run({ rules: {}, months }, 30 * DAY)).toEqual([0, "pending"]);
  });

  it("adds the substitute when the step is overdue", async () => {
    const { db, engine, notifications, open, client } = setup({ approval: { deadlineHours: "2", overdueAction: "substitute", substituteId: "backup" } });
    const step = await open();
    const overdue = new ApprovalOverdueService(fakeOverdueClient(db, client) as never, engine, { applyActive: async () => ({ delegations: 0, stepsAdded: 0 }) } as never);

    expect(await overdue.tick(new Date(step.dueAt.getTime() + 1))).toMatchObject({ substituted: 1 });
    expect(db.assignees.find((item) => item.employeeId === "backup")).toMatchObject({ resolvedFrom: "substitute", status: "pending" });
    expect(notifications.notify).toHaveBeenLastCalledWith(expect.objectContaining({ event: "approval.assigned", recipients: { employeeIds: ["backup"] } }));
    expect(await overdue.tick(new Date(step.dueAt.getTime() + 2))).toMatchObject({ substituted: 0 });
  });

  it("reminds an hour before, then once a day while overdue", async () => {
    const { db, engine, notifications, open, client } = setup({ approval: { deadlineHours: "3" } });
    const step = await open();
    const overdue = new ApprovalOverdueService(fakeOverdueClient(db, client) as never, engine, { applyActive: async () => ({ delegations: 0, stepsAdded: 0 }) } as never);
    const due = step.dueAt.getTime();

    expect(await overdue.tick(new Date(due - 30 * 60_000))).toMatchObject({ reminded: 1 });
    expect(await overdue.tick(new Date(due - 20 * 60_000))).toMatchObject({ reminded: 0 });
    expect(notifications.notify).toHaveBeenLastCalledWith(expect.objectContaining({ event: "approval.due_soon", recipients: { employeeIds: ["head"] } }));

    expect(await overdue.tick(new Date(due + 60_000))).toMatchObject({ overdueReminded: 1 });
    expect(await overdue.tick(new Date(due + 2 * 3600_000))).toMatchObject({ overdueReminded: 0 });
    expect(await overdue.tick(new Date(due + 25 * 3600_000))).toMatchObject({ overdueReminded: 1 });
    expect(db.requests[0].status).toBe("pending");
  });
});

// The step queries of ApprovalOverdueService over the same in-memory rows.
function fakeOverdueClient(db: Row, client: Row, lock?: { rules: Row; months?: Row[]; templates?: Row[] }) {
  const withParts = (step: Row) => {
    const request = db.requests.find((row: Row) => row.id === step.requestId);
    return {
      ...step,
      assignees: db.assignees.filter((item: Row) => item.stepId === step.id && item.status === "pending").map((item: Row) => ({ employeeId: item.employeeId })),
      request: { ...request, workflowVersion: db.versions.find((row: Row) => row.id === request.workflowVersionId) ?? null }
    };
  };
  const live = (step: Row) => step.status === "active" && db.requests.find((row: Row) => row.id === step.requestId)?.status === "pending";
  return {
    approvalStep: {
      findMany: async ({ where }: Row) =>
        db.steps
          .filter(live)
          .filter((step: Row) => step.dueAt)
          .filter((step: Row) =>
            "preDueRemindedAt" in where
              ? step.preDueRemindedAt == null && step.dueAt > where.dueAt.gt && step.dueAt <= where.dueAt.lte
              : step.overdueHandledAt == null && step.dueAt <= where.dueAt.lte
          )
          .map(withParts),
      updateMany: async ({ where, data }: Row) => {
        const rows = db.steps.filter((step: Row) => step.id === where.id && Object.entries(where).every(([key, value]) => key === "id" || (step[key] ?? null) === value));
        rows.forEach((row: Row) => Object.assign(row, data));
        return { count: rows.length };
      }
    },
    adminSetting: { findUnique: async () => ({ payload: lock?.rules ?? null }) },
    attendancePeriod: { findMany: async () => lock?.months ?? [] },
    attendanceTemplatePeriod: { findMany: async () => lock?.templates ?? [] },
    request: { findMany: async ({ where }: Row) => db.requests.filter((row: Row) => row.status === "pending" && where.type.in.includes(row.type))
      .map((row: Row) => ({ ...row, steps: db.steps.filter((step: Row) => step.requestId === row.id && step.status === "active") })) },
    requestFollower: { findMany: async () => [] },
    approvalAction: { create: async ({ data }: Row) => db.actions.push(data) },
    $transaction: async (run: (tx: Row) => unknown) => run(client)
  };
}
