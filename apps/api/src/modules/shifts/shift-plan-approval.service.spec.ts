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
    shiftAssignmentPlan: { findUnique: jest.fn(({ where }: { where: { id: string } }) => Promise.resolve(where.id === "p" ? slip : { id: where.id, active: false, updatedAt })) },
    approvalAssignee: { findFirst: jest.fn().mockResolvedValue(null) },
    auditLog: { create: jest.fn() },
    request: { update: jest.fn().mockResolvedValue({ ...request, status: "returned" }) }
  };
  const engine = { reopen: jest.fn(), submit: jest.fn().mockResolvedValue(["notice"]), dispatch: jest.fn() };
  const recalc = { request: jest.fn() };
  const service = new ShiftPlanApprovalService({ $transaction: (run: (client: typeof tx) => unknown) => run(tx) } as never, {} as never, engine as never,
    { resolve: jest.fn().mockResolvedValue({ level: "company" }) } as never, { contextFields: () => ({}) } as never, recalc as never);
  return { service, tx, engine, recalc };
}

describe("AT-58 hoàn duyệt phiếu không duyệt", () => {
  it("sends the slip back to waiting for whoever rejected it this round", async () => {
    const { service, tx, engine, recalc } = setup();
    tx.approvalAssignee.findFirst.mockResolvedValue({ id: "a" });
    await expect(service.reopenRejected(as("head"), "p", updatedAt, "")).resolves.toEqual({ id: "p", active: false });
    expect(tx.approvalAssignee.findFirst).toHaveBeenCalledWith({ where: { employeeId: "head", status: "rejected", step: { requestId: "r", round: 2 } } });
    expect(engine.reopen.mock.invocationCallOrder[0]).toBeLessThan(engine.submit.mock.invocationCallOrder[0]);
    expect(engine.dispatch).toHaveBeenCalledWith(["notice"], expect.anything());
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "shift_plan.withdraw", entityId: "p" }) });
    expect(recalc.request).not.toHaveBeenCalled();
  });

  it("lets the system administrator do it and refuses everyone else", async () => {
    const admin = setup();
    await admin.service.reopenRejected(as("admin", "system_admin"), "p", updatedAt, "");
    expect(admin.engine.submit).toHaveBeenCalled();
    const other = setup();
    await expect(other.service.reopenRejected(as("peer"), "p", updatedAt, "")).rejects.toThrow("người đã từ chối");
    expect(other.engine.reopen).not.toHaveBeenCalled();
  });

  it("refuses an old screen, another status and a revision whose original no longer applies", async () => {
    const admin = as("admin", "system_admin");
    await expect(setup().service.reopenRejected(admin, "p", new Date(0), "")).rejects.toThrow("tải lại");
    await expect(setup("pending").service.reopenRejected(admin, "p", updatedAt, "")).rejects.toThrow("tải lại");
    await expect(setup("rejected", { supersedesId: "old" }).service.reopenRejected(admin, "p", updatedAt, "")).rejects.toThrow("nhân bản");
  });
});
