jest.mock("jose", () => ({}));
import { ShiftPlanApprovalService } from "./shift-plan-approval.service";

const updatedAt = new Date("2026-12-28T03:00:00Z");
const as = (employeeId: string, adminRole = "user") => ({ account: { id: `account-${employeeId}`, employeeId, adminRole } }) as never;

function setup(status = "rejected", plan: Record<string, unknown> = {}) {
  const request = { id: "r", status, round: 2, version: 5 };
  const slip = {
    id: "p", active: false, title: "QA", updatedAt, supersedesId: null, scope: { level: "company" }, from: updatedAt, to: null,
    config: { kind: "individual", category: "regular", rows: [] }, approvalLink: { requestId: "r", request }, ...plan
  };
  const tx = {
    attendancePeriod: { findFirst: jest.fn().mockResolvedValue(null) },
    shiftAssignmentPlan: { findFirst: jest.fn().mockResolvedValue(null), update: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), findUnique: jest.fn(({ where }: { where: { id: string } }) => Promise.resolve(where.id === "p" ? slip : { id: where.id, active: false, updatedAt })) },
    approvalAssignee: { findFirst: jest.fn().mockResolvedValue(null) },
    auditLog: { create: jest.fn() },
    request: { update: jest.fn().mockResolvedValue({ ...request, status: "returned" }) }
  };
  const engine = { waitsForApproval: jest.fn().mockResolvedValue(true), reopen: jest.fn(), submit: jest.fn().mockResolvedValue(["notice"]), dispatch: jest.fn() };
  const recalc = { request: jest.fn() };
  const prisma = { $transaction: (run: (client: typeof tx) => unknown) => run(tx), attendancePolicy: { findUnique: jest.fn().mockResolvedValue(null) }, employee: { findMany: jest.fn().mockResolvedValue([{ id: "qa" }]) } };
  const service = new ShiftPlanApprovalService(prisma as never, {} as never, engine as never,
    { resolve: jest.fn().mockResolvedValue({ level: "company" }), employeeWhere: () => ({}) } as never, { contextFields: () => ({}) } as never, recalc as never);
  return { service, tx, engine, recalc };
}

describe("AT-58 hoàn duyệt phiếu", () => {
  it("sends the slip back to waiting for whoever rejected it this round", async () => {
    const { service, tx, engine, recalc } = setup();
    tx.approvalAssignee.findFirst.mockResolvedValue({ id: "a" });
    await expect(service.withdraw(as("head"), "p", updatedAt, "")).resolves.toEqual({ id: "p", active: false });
    expect(tx.approvalAssignee.findFirst).toHaveBeenCalledWith({ where: { employeeId: "head", status: "rejected", step: { requestId: "r", round: 2 } } });
    expect(engine.reopen.mock.invocationCallOrder[0]).toBeLessThan(engine.submit.mock.invocationCallOrder[0]);
    expect(engine.dispatch).toHaveBeenCalledWith(["notice"], expect.anything());
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "shift_plan.withdraw", entityId: "p" }) });
    expect(recalc.request).not.toHaveBeenCalled();
  });

  it("lets the system administrator do it and refuses everyone else", async () => {
    const admin = setup();
    await admin.service.withdraw(as("admin", "system_admin"), "p", updatedAt, "");
    expect(admin.engine.submit).toHaveBeenCalled();
    const other = setup();
    await expect(other.service.withdraw(as("peer"), "p", updatedAt, "")).rejects.toThrow("người đã từ chối");
    expect(other.engine.reopen).not.toHaveBeenCalled();
  });

  it("refuses an old screen, another status and a revision whose original no longer applies", async () => {
    const admin = as("admin", "system_admin");
    await expect(setup().service.withdraw(admin, "p", new Date(0), "")).rejects.toThrow("tải lại");
    await expect(setup("pending").service.withdraw(admin, "p", updatedAt, "")).rejects.toThrow("tải lại");
    await expect(setup("rejected", { supersedesId: "old" }).service.withdraw(admin, "p", updatedAt, "")).rejects.toThrow("nhân bản");
  });

  it("takes an approved slip out of the schedule and sends it back to waiting", async () => {
    const { service, tx, engine, recalc } = setup("approved", { active: true, to: updatedAt });
    tx.approvalAssignee.findFirst.mockResolvedValue({ id: "a" });
    await service.withdraw(as("head"), "p", updatedAt, "");
    expect(tx.approvalAssignee.findFirst).toHaveBeenCalledWith({ where: expect.objectContaining({ status: "approved" }) });
    expect(tx.shiftAssignmentPlan.updateMany).toHaveBeenCalledWith({ where: { id: "p", active: true, updatedAt }, data: { active: false, withdrawnAt: null } });
    expect(engine.reopen).toHaveBeenCalled();
    expect(engine.submit).toHaveBeenCalled();
    expect(recalc.request).toHaveBeenCalledWith(expect.objectContaining({ employeeIds: ["qa"], reason: "schedule" }));
  });

  it("restores the version it replaced and sends that version's date for the next approval", async () => {
    const { service, tx } = setup("approved", { active: true, to: updatedAt, supersedesId: "old" });
    tx.shiftAssignmentPlan.findUnique.mockImplementation(({ where }) => Promise.resolve((where.id === "p"
      ? { id: "p", active: true, title: "QA", updatedAt, supersedesId: "old", scope: { level: "company" }, from: updatedAt, to: updatedAt, config: { kind: "individual", category: "regular", rows: [] }, approvalLink: { requestId: "r", request: { id: "r", status: "approved", round: 1, version: 2 } } }
      : { id: "old", active: false, updatedAt: new Date(0), scope: { level: "company" }, from: updatedAt, to: updatedAt, config: { kind: "individual", rows: [] } }) as never));
    await service.withdraw(as("admin", "system_admin"), "p", updatedAt, "");
    expect(tx.shiftAssignmentPlan.update).toHaveBeenCalledWith({ where: { id: "old" }, data: { active: true, updatedAt: new Date(0) } });
    expect(tx.request.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ payload: expect.objectContaining({ previousUpdatedAt: new Date(0).toISOString() }) }) }));
  });

  it("leaves the slip withdrawn when its workflow would approve it again at once, or it has none", async () => {
    const admin = as("admin", "system_admin");
    const a = setup("approved", { active: true, to: updatedAt });
    a.engine.waitsForApproval.mockResolvedValue(false);
    await a.service.withdraw(admin, "p", updatedAt, "");
    expect(a.tx.shiftAssignmentPlan.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { active: false, withdrawnAt: expect.any(Date) } }));
    expect(a.engine.reopen).toHaveBeenCalled();
    expect(a.engine.submit).not.toHaveBeenCalled();
    const b = setup("approved", { active: true, to: updatedAt, approvalLink: null });
    await b.service.withdraw(admin, "p", updatedAt, "");
    expect(b.engine.reopen).not.toHaveBeenCalled();
    expect(b.engine.submit).not.toHaveBeenCalled();
  });

  it("refuses an approved slip in a locked period", async () => {
    const { service, tx, engine } = setup("approved", { active: true, to: updatedAt });
    tx.attendancePeriod.findFirst.mockResolvedValue({ month: "2026-12" });
    await expect(service.withdraw(as("admin", "system_admin"), "p", updatedAt, "")).rejects.toThrow("đã chốt");
    expect(engine.reopen).not.toHaveBeenCalled();
  });
});
