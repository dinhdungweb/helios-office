import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { WorkflowRunsService } from "./workflow-runs.service";
import { identifyWorkflowRun, validateWorkflowCodePattern } from "./workflow-settings";
import { WorkflowTemplatesService } from "./workflow-templates.service";

const user = (employeeId: string | null, admin = false) =>
  ({ sub: "s", roles: [], claims: {}, account: { id: `acc-${employeeId ?? "admin"}`, email: null, displayName: "U", employeeId, adminRole: admin ? "system_admin" : "user", accountStatus: "active", effectivePermissionKeys: [] } }) as unknown as AuthenticatedUser;

const definition = {
  form: { name: "", alias: "", fields: [] },
  manager: { mode: "creator", employeeIds: [] },
  allowManagerChange: false,
  followerIds: [],
  nodes: [
    { id: "n1", type: "task", name: "Tìm NCC", assigneeIds: ["emp-2"], duration: 1, unit: "day", description: "" },
    { id: "n2", type: "task", name: "GĐ duyệt", assigneeIds: ["emp-3"], duration: 2, unit: "hour", description: "" }
  ]
};

function prismaMock() {
  const tx = {
    workflowRun: { create: jest.fn().mockResolvedValue({ id: "run-1", codeNumber: 7 }), findFirst: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), update: jest.fn().mockImplementation(({ where, data }) => Promise.resolve({ id: where.id, ...data })), count: jest.fn().mockResolvedValue(0) },
    $queryRaw: jest.fn().mockResolvedValue([]),
    adminSetting: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() },
    workflowRunTask: { update: jest.fn(), updateMany: jest.fn() },
    workflowRunEvent: { create: jest.fn() },
    workflowTemplate: { findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
    auditLog: { create: jest.fn() }
  };
  const prisma = {
    ...tx,
    employee: { findMany: jest.fn().mockImplementation(({ where }) => Promise.resolve((where.id?.in ?? []).map((id: string) => ({ id, fullName: `Name ${id}`, code: id })))) },
    department: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn((work: (client: typeof tx) => unknown) => work(tx))
  };
  return { prisma, tx };
}

describe("WorkflowTemplatesService (WF-01 / WF-02)", () => {
  it("lets only system administrators manage templates", async () => {
    const { prisma } = prismaMock();
    const service = new WorkflowTemplatesService(prisma as never, { contextFields: () => ({}) } as never);
    await expect(service.list(user("emp-1"), {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.create(user("emp-1"), { name: "A", status: "active", definition: {} })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("refuses a stale version when updating", async () => {
    const { prisma, tx } = prismaMock();
    tx.workflowTemplate.findFirst.mockResolvedValueOnce({ id: "t1", version: 2, definition }).mockResolvedValueOnce(null);
    tx.workflowTemplate.updateMany.mockResolvedValue({ count: 0 });
    const service = new WorkflowTemplatesService(prisma as never, { contextFields: () => ({}) } as never);
    await expect(service.update(user(null, true), "t1", { name: "A", status: "active", definition, version: 1 })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
});

describe("WorkflowRunsService (WF-05 / WF-06)", () => {
  it("starts a run with the first step in progress and a sequential code", async () => {
    const { prisma, tx } = prismaMock();
    prisma.workflowTemplate.findFirst.mockResolvedValue({ id: "t1", status: "active", version: 3, definition });
    const service = new WorkflowRunsService(prisma as never, { contextFields: () => ({}) } as never);
    jest.spyOn(service, "get").mockResolvedValue({ id: "run-1" } as never);
    await service.create(user("emp-1"), { templateId: "t1", title: "Đề xuất mua chuột", startAt: "2026-12-18T02:00:00.000Z" });
    const data = tx.workflowRun.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ managerId: "emp-1", templateVersion: 3, createdById: "emp-1" });
    expect(tx.workflowRun.update).toHaveBeenCalledWith({ where: { id: "run-1" }, data: { code: "QT00007" } });
    expect(data.endAt.toISOString()).toBe("2026-12-19T04:00:00.000Z");
    expect(data.tasks.create.map((task: { status: string }) => task.status)).toEqual(["doing", "waiting"]);
    expect(data.tasks.create[0].dueAt.toISOString()).toBe("2026-12-19T02:00:00.000Z");
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "workflow_run.create" }) }));
  });

  it("gives steps set to Người tạo công việc to whoever starts the process", async () => {
    const { prisma, tx } = prismaMock();
    const creatorStep = { ...definition, nodes: [{ ...definition.nodes[0], assigneeIds: ["$creator", "emp-2"] }] };
    prisma.workflowTemplate.findFirst.mockResolvedValue({ id: "t1", status: "active", version: 1, definition: creatorStep });
    const service = new WorkflowRunsService(prisma as never, { contextFields: () => ({}) } as never);
    jest.spyOn(service, "get").mockResolvedValue({ id: "run-1" } as never);
    await service.create(user("emp-5"), { templateId: "t1", title: "A" });
    expect(tx.workflowRun.create.mock.calls[0][0].data.tasks.create[0].assigneeIds).toEqual(["emp-5", "emp-2"]);
  });

  it("refuses a manager change the template does not allow", async () => {
    const { prisma } = prismaMock();
    prisma.workflowTemplate.findFirst.mockResolvedValue({ id: "t1", status: "active", version: 1, definition });
    const service = new WorkflowRunsService(prisma as never, { contextFields: () => ({}) } as never);
    await expect(service.create(user("emp-1"), { templateId: "t1", title: "A", managerId: "emp-9" })).rejects.toThrow("không cho phép thay đổi người quản lý");
  });

  const run = (tasks: { id: string; status: string }[]) => ({
    id: "run-1", status: "running", managerId: "emp-1", definition,
    tasks: tasks.map((task, index) => ({ ...task, sortOrder: index, nodeId: `n${index + 1}`, name: `B${index + 1}`, assigneeIds: [`emp-${index + 2}`] }))
  });

  it("completing a step starts the next one; the last one completes the run", async () => {
    const { prisma, tx } = prismaMock();
    const service = new WorkflowRunsService(prisma as never, { contextFields: () => ({}) } as never);
    jest.spyOn(service, "get").mockResolvedValue({} as never);
    tx.workflowRun.findFirst.mockResolvedValueOnce(run([{ id: "k1", status: "doing" }, { id: "k2", status: "waiting" }]));
    await service.complete(user("emp-2"), "run-1", "k1", { version: 1, note: "Đã tìm" });
    expect(tx.workflowRunTask.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "k2" }, data: expect.objectContaining({ status: "doing" }) }));
    expect(tx.workflowRun.update).not.toHaveBeenCalled();

    tx.workflowRun.findFirst.mockResolvedValueOnce(run([{ id: "k1", status: "done" }, { id: "k2", status: "doing" }]));
    await service.complete(user("emp-3"), "run-1", "k2", { version: 2 });
    expect(tx.workflowRun.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "completed" }) }));
  });

  it("cancelling a step cancels the run and skips the remaining steps", async () => {
    const { prisma, tx } = prismaMock();
    const service = new WorkflowRunsService(prisma as never, { contextFields: () => ({}) } as never);
    jest.spyOn(service, "get").mockResolvedValue({} as never);
    tx.workflowRun.findFirst.mockResolvedValueOnce(run([{ id: "k1", status: "doing" }, { id: "k2", status: "waiting" }]));
    await service.cancel(user("emp-1"), "run-1", "k1", { version: 1 });
    expect(tx.workflowRunTask.updateMany).toHaveBeenCalledWith({ where: { runId: "run-1", status: "waiting" }, data: { status: "skipped" } });
    expect(tx.workflowRun.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: "cancelled" }) }));
  });

  it("only the assignee or the manager may act, and a stale version is refused", async () => {
    const { prisma, tx } = prismaMock();
    const service = new WorkflowRunsService(prisma as never, { contextFields: () => ({}) } as never);
    tx.workflowRun.findFirst.mockResolvedValueOnce(run([{ id: "k1", status: "doing" }]));
    await expect(service.complete(user("emp-7"), "run-1", "k1", { version: 1 })).rejects.toBeInstanceOf(ForbiddenException);
    tx.workflowRun.findFirst.mockResolvedValueOnce(run([{ id: "k1", status: "doing" }]));
    tx.workflowRun.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.complete(user("emp-2"), "run-1", "k1", { version: 1 })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.workflowRunEvent.create).not.toHaveBeenCalled();
  });
});

describe("Cài đặt quy trình (WF-13)", () => {
  const settings = (payload: unknown) => ({ payload });

  it("lets the listed people create templates and change only their own", async () => {
    const { prisma, tx } = prismaMock();
    prisma.adminSetting.findUnique.mockResolvedValue(settings({ creatorIds: ["emp-1"] }));
    const service = new WorkflowTemplatesService(prisma as never, { contextFields: () => ({}) } as never);
    await expect(service.access(user("emp-1"))).resolves.toEqual({ admin: false, creator: true });
    await expect(service.create(user("emp-9"), { name: "A", status: "active", definition })).rejects.toBeInstanceOf(ForbiddenException);
    tx.workflowTemplate.findFirst.mockResolvedValueOnce(null);
    await expect(service.update(user("emp-1"), "t1", { name: "A", status: "active", definition, version: 1 })).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.workflowTemplate.findFirst).toHaveBeenCalledWith({ where: { createdById: "acc-emp-1", id: "t1", deletedAt: null } });
    await expect(service.getSettings(user("emp-1"))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("builds the process code from the configured structure and moves the counter", async () => {
    const { tx } = prismaMock();
    tx.adminSetting.findUnique.mockResolvedValue(settings({ code: { enabled: true, pattern: "{process_code}-{count,3}", next: 12, allowManual: false } }));
    tx.workflowRun.findFirst.mockResolvedValueOnce({ id: "taken" }).mockResolvedValueOnce(null);
    const code = await identifyWorkflowRun(tx as never, { codeNumber: 5, employeeId: "emp-1", template: { id: "t1", code: "MUA" } });
    expect(code).toBe("MUA-013");
    expect(tx.adminSetting.upsert).toHaveBeenCalledWith(expect.objectContaining({ update: expect.objectContaining({ payload: expect.objectContaining({ code: expect.objectContaining({ next: 14 }) }) }) }));
    await expect(identifyWorkflowRun(tx as never, { requested: "TAY-1", codeNumber: 6, employeeId: "emp-1", template: { id: "t1", code: "MUA" } })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("keeps QT + row number while the structure is off, and takes a typed code when editing is allowed", async () => {
    const { tx } = prismaMock();
    await expect(identifyWorkflowRun(tx as never, { codeNumber: 42, employeeId: null, template: { id: "t1", code: null } })).resolves.toBe("QT00042");
    tx.adminSetting.findUnique.mockResolvedValue(settings({ code: { enabled: true, pattern: "{count}", next: 1, allowManual: true } }));
    tx.workflowRun.findFirst.mockResolvedValueOnce(null);
    await expect(identifyWorkflowRun(tx as never, { requested: "HĐ-01", codeNumber: 43, employeeId: null, template: { id: "t1", code: null } })).resolves.toBe("HĐ-01");
    expect(() => validateWorkflowCodePattern("{oops}_{count}")).toThrow(BadRequestException);
    expect(validateWorkflowCodePattern(" {process_code}_{date,\"Y\"}_{count,4} ")).toBe("{process_code}_{date,\"Y\"}_{count,4}");
  });
});
