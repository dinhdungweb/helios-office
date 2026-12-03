import { ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleInit } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { ApprovalEngineService, type Notice } from "../approvals/engine/approval-engine.service";
import { pickWorkflow } from "../approvals/engine/runner";
import { RequestTypeRegistry, type HandlerContext, type RequestTypeHandler } from "../approvals/engine/request-types";
import type { AuthenticatedUser } from "../auth/auth.types";
import { TwoFactorGateService } from "../auth/two-factor-gate.service";
import { coversPayrollCycle } from "./payroll-cycle-scope";
import { lockPayrollSettings, readPayrollSettings } from "./payroll-settings";

const manage = ["permission.payroll.manage"];
const view = [...manage, "permission.payroll.view"];
const cycleSelect = { id: true, status: true, approvalRequestId: true, showPayslip: true, periodStart: true, payslipNotice: { select: { dispatchedAt: true } },
  approvalRequest: { select: { status: true, needsAttention: true, code: true, workflowVersion: { select: { version: true, workflow: { select: { name: true } } } } } } } as const;

@Injectable()
export class PayrollCycleApprovalService implements OnModuleInit, RequestTypeHandler {
  readonly type = "payroll_cycle" as const;
  readonly internalOnly = true;

  constructor(private readonly prisma: PrismaService, private readonly registry: RequestTypeRegistry,
    private readonly engine: ApprovalEngineService, private readonly scopes: DataScopeService, private readonly audit: AuditService,
    private readonly twoFactor: TwoFactorGateService) {}

  onModuleInit() { this.registry.register(this); }

  async prepare(): Promise<never> { throw new ForbiddenException("Tạo yêu cầu duyệt từ kỳ lương."); }

  conditionFields() { return []; }
  conditionRecord() { return {}; }

  async present(request: Request, user: AuthenticatedUser) {
    const cycle = await this.prisma.payrollCycle.findUnique({ where: { approvalRequestId: request.id }, select: { id: true } });
    const allowed = Boolean(cycle && await this.hasWholeCycle(this.prisma, user, cycle.id, view));
    return { payload: allowed && cycle ? { cycleId: cycle.id } : {}, canDecide: allowed && request.requesterId !== user.account?.employeeId, canCancel: false };
  }

  async authorizeDecision(request: Request, context: HandlerContext) {
    const cycle = await context.tx.payrollCycle.findUnique({ where: { approvalRequestId: request.id }, select: { id: true, status: true } });
    const user = context.actorSession;
    if (!cycle || cycle.status !== "reviewing" || !user || request.requesterId === context.actorId || !(await this.hasWholeCycle(context.tx, user, cycle.id, view))) {
      throw new ForbiddenException("Cần quyền xem toàn bộ kỳ lương và là người duyệt được giao.");
    }
    await this.twoFactor.check(user, { stepUp: "payroll", allowPending: false });
  }

  async onSubmitted(request: Request, { tx }: HandlerContext) {
    const cycle = await tx.payrollCycle.findUnique({ where: { approvalRequestId: request.id }, select: { status: true } });
    if (cycle?.status !== "reviewing" || !request.workflowVersionId) {
      throw new ConflictException("Trình duyệt từ kỳ lương với quy trình đang hoạt động.");
    }
  }

  async onApproved(request: Request, context: HandlerContext) { await this.finish(request, context, "approved"); }
  async onWithdrawn(request: Request, context: HandlerContext) { await this.finish(request, context, "locked"); }

  async onCancelledAfterApproval(): Promise<never> {
    throw new ConflictException("Kết quả duyệt của kỳ lương đã được xác nhận.");
  }

  async details(user: AuthenticatedUser, id: string) {
    const cycle = await this.prisma.payrollCycle.findFirst({ where: { id, deletedAt: null }, select: cycleSelect });
    if (!cycle || !(await this.hasWholeCycle(this.prisma, user, id, view))) throw new NotFoundException("Không tìm thấy kỳ lương.");
    const configuration = await readPayrollSettings(this.prisma);
    return { requestId: cycle.approvalRequestId, request: cycle.approvalRequest, payslipNotice: cycle.payslipNotice,
      required: configuration.useApprovalWorkflow || Boolean(cycle.approvalRequestId) || cycle.status === "reviewing" };
  }

  async submit(user: AuthenticatedUser, id: string) {
    const scope = await this.scopes.resolve(user, manage);
    const outcome = await this.prisma.$transaction(async (tx) => {
      const status = await this.lockRow(tx, id);
      if (!(await coversPayrollCycle(tx, id, scope, this.scopes))) throw new ForbiddenException("Cần quyền quản lý toàn bộ kỳ lương.");
      const cycle = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: { approvalRequestId: true } });
      if ((status === "reviewing" || status === "approved") && cycle.approvalRequestId) return { id, status, notices: [] };
      if (status !== "locked" && status !== "reviewing" && status !== "approved") throw new ConflictException("Cần chốt kỳ trước khi trình duyệt.");
      return { id, ...(await this.start(tx, id, user)) };
    });
    await this.dispatch(outcome.notices, user);
    return { id, status: outcome.status };
  }

  async start(tx: Prisma.TransactionClient, id: string, user: AuthenticatedUser) {
    const requesterId = user.account?.employeeId;
    if (!requesterId) throw new ForbiddenException("Gắn tài khoản với hồ sơ nhân sự trước khi trình duyệt bảng lương.");
    const definitions = await tx.approvalWorkflowDefinition.findMany({ where: { objectType: this.type, status: "active" },
      select: { id: true, currentVersion: true, subObject: true, objectType: true, status: true, updatedAt: true } });
    const selected = pickWorkflow(definitions, this.type, null);
    if (!selected) throw new ConflictException("Cần kích hoạt quy trình duyệt cho đối tượng Bảng lương trong Cài đặt.");
    const cycle = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: { periodStart: true } });
    const [sequence] = await tx.$queryRaw<{ value: bigint }[]>`SELECT nextval('request_code_seq') AS value`;
    const period = cycle.periodStart.toISOString().slice(0, 7).split("-");
    const request = await tx.request.create({ data: { type: this.type, title: `Duyệt bảng lương tháng ${period[1]}/${period[0]}`,
      code: `BL-${period[0]}-${String(sequence.value).padStart(6, "0")}`, requesterId, payload: {} } });
    await tx.payrollCycle.update({ where: { id }, data: { status: "reviewing", approvalRequestId: request.id } });
    const notices = await this.engine.submit(tx, request, { employeeId: requesterId, accountId: user.account?.id });
    const result = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: { status: true } });
    await this.writeAudit(tx, id, "submit", requesterId, { requestId: request.id, status: result.status }, user.account?.id);
    return { status: result.status, notices };
  }

  async publish(user: AuthenticatedUser, id: string) {
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      const status = await this.lockRow(tx, id);
      if (!(await coversPayrollCycle(tx, id, scope, this.scopes))) throw new ForbiddenException("Cần quyền quản lý toàn bộ kỳ lương.");
      if (status === "published") return { id, status };
      await lockPayrollSettings(tx);
      const settings = await readPayrollSettings(tx);
      const cycle = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: cycleSelect });
      const approved = status === "approved" && cycle.approvalRequest?.status === "approved";
      const noApprovalRequired = (status === "locked" || status === "approved") && !cycle.approvalRequestId && !settings.useApprovalWorkflow;
      if (!approved && !noApprovalRequired) throw new ConflictException("Cần hoàn tất chốt và duyệt kỳ lương trước khi công bố.");
      const publishedAt = new Date();
      await tx.payrollCycle.update({ where: { id }, data: { status: "published", publishedAt } });
      if (cycle.showPayslip) await tx.payrollPayslipNotice.create({ data: { cycleId: id } });
      await this.writeAudit(tx, id, "publish", user.account?.employeeId, { status: "published", showPayslip: cycle.showPayslip }, user.account?.id);
      return { id, status: "published" as const };
    });
  }

  async sendPayslips(user: AuthenticatedUser, id: string) {
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      const status = await this.lockRow(tx, id);
      if (!(await coversPayrollCycle(tx, id, scope, this.scopes))) throw new ForbiddenException("Cần quyền quản lý toàn bộ kỳ lương.");
      const cycle = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: { showPayslip: true, payslipNotice: { select: { dispatchedAt: true } } } });
      if (status !== "published" || !cycle.showPayslip) throw new ConflictException("Chỉ gửi được phiếu của kỳ đã công bố và cho phép xem phiếu lương.");
      if (!cycle.payslipNotice) {
        await tx.payrollPayslipNotice.create({ data: { cycleId: id } });
        await this.writeAudit(tx, id, "send_payslips", user.account?.employeeId, {}, user.account?.id);
      }
      return { id, dispatched: Boolean(cycle.payslipNotice?.dispatchedAt) };
    });
  }

  dispatch(notices: Notice[], user: AuthenticatedUser) {
    return this.engine.dispatch(notices, { employeeId: user.account?.employeeId ?? "", accountId: user.account?.id });
  }

  private async hasWholeCycle(tx: Prisma.TransactionClient, user: AuthenticatedUser, id: string, permissions: string[]) {
    const account = user.account;
    if (account?.accountStatus !== "active" || (account.adminRole !== "system_admin" && !permissions.some((permission) => account.effectivePermissionKeys.includes(permission)))) return false;
    const scope = await this.scopes.resolve(user, permissions);
    return coversPayrollCycle(tx, id, scope, this.scopes);
  }

  private async lockRow(tx: Prisma.TransactionClient, id: string) {
    const [row] = await tx.$queryRaw<{ status: string }[]>`SELECT "status" FROM "PayrollCycle" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE`;
    if (!row) throw new NotFoundException("Không tìm thấy kỳ lương.");
    return row.status;
  }

  private async finish(request: Request, { tx, actorId, actorSession }: HandlerContext, status: "approved" | "locked") {
    const cycle = await tx.payrollCycle.findUnique({ where: { approvalRequestId: request.id }, select: { id: true } });
    if (!cycle) return;
    const updated = await tx.payrollCycle.updateMany({ where: { id: cycle.id, status: "reviewing", approvalRequestId: request.id }, data: { status } });
    if (updated.count) await this.writeAudit(tx, cycle.id, status === "approved" ? "approve" : "return", actorId,
      { status, requestId: request.id, requestStatus: request.status }, actorSession?.account?.id);
  }

  private writeAudit(tx: Prisma.TransactionClient, id: string, action: string, actorId: string | null | undefined,
    afterValue: Prisma.InputJsonObject, actorAccountId?: string) {
    return tx.auditLog.create({ data: { ...this.audit.contextFields(), actorId, actorAccountId,
      entityType: "PayrollCycle", entityId: id, action: `payroll_cycle.${action}`, afterValue } });
  }
}
