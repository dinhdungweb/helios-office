import { ConflictException, ForbiddenException, HttpException, Injectable, Logger, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { QueueService } from "../../common/queue/queue.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PayrollCycleCalculationService } from "./payroll-cycle-calculation.service";
import { coversPayrollCycle } from "./payroll-cycle-scope";

export const PAYROLL_CALCULATION_QUEUE = "payroll-calculation";
type Target = { employeeId: string; revision?: string };
type Failure = { employeeId: string; code: string };
const labels: Record<string, string> = {
  source: "Nguồn dữ liệu hoặc dòng lương đã thay đổi. Kiểm tra bảng công và hồ sơ lương.",
  attendance: "Người yêu cầu không xem được bảng chấm công của bảng lương này nên không lấy được số công mới nhất.",
  inputs: "Thiếu dữ liệu nhập hoặc công thức không hợp lệ.",
  access: "Người yêu cầu không còn đủ quyền tính lương.",
  missing: "Nhân sự không còn thuộc bảng lương hoặc phạm vi quản lý.",
  system: "Không hoàn tất tính lương. Kết quả cũ được giữ lại.",
  queue: "Chưa kết nối được hàng đợi tính lương. Hãy thử lại."
};

@Injectable()
export class PayrollCalculationRunsService {
  private readonly logger = new Logger(PayrollCalculationRunsService.name);

  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService,
    private readonly queue: QueueService, private readonly calculations: PayrollCycleCalculationService,
    private readonly audit: AuditService) {}

  // PY-08: people who join a payroll are calculated right away, like on 1Office. They have already joined, so nothing here may fail that request.
  async calculateNew(user: AuthenticatedUser, id: string) {
    try { await this.request(user, id, true); }
    catch (error) {
      if (!(error instanceof HttpException)) this.logger.error(`Automatic payroll calculation of ${id} did not start`, error instanceof Error ? error.stack : undefined);
    }
  }

  // With `newOnly`, just the people without a result yet; the whole payroll again when its last run still has errors.
  async request(user: AuthenticatedUser, id: string, newOnly = false) {
    if (!user.account || user.account.accountStatus !== "active") throw new ForbiddenException();
    const scope = await this.scopes.resolve(user, ["permission.payroll.manage"]);
    const run = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "PayrollCycle" WHERE "id" = ${id} FOR UPDATE`;
      if (!await coversPayrollCycle(tx, id, scope, this.scopes)) throw new ForbiddenException("Cần quyền quản lý toàn bộ bảng lương.");
      const active = await tx.payrollCalculationRun.findFirst({ where: { payrollCycleId: id, status: { in: ["queued", "running"] } } });
      if (active && !newOnly) return active;
      const cycle = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: {
        status: true, pinnedTemplate: true, calculationOutputs: true,
        members: { select: { employeeId: true } }, items: { select: { employeeId: true, updatedAt: true } }
      } });
      if (cycle.status !== "draft" || !cycle.pinnedTemplate) throw new ConflictException("Cần bảng lương chưa chốt có công thức.");
      if (!cycle.calculationOutputs) throw new ConflictException("Chọn cột Thực lĩnh trong Nhập số liệu của nhân sự đầu tiên trước khi tính cả kỳ.");
      const targets = new Map<string, Target>(cycle.members.map(row => [row.employeeId, { employeeId: row.employeeId }]));
      const last = newOnly && !active
        ? await tx.payrollCalculationRun.findFirst({ where: { payrollCycleId: id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { status: true } }) : null;
      if (newOnly && last?.status !== "failed") for (const row of cycle.items) targets.delete(row.employeeId);
      else for (const row of cycle.items) targets.set(row.employeeId, { employeeId: row.employeeId, revision: row.updatedAt.toISOString() });
      if (!targets.size) throw new ConflictException("Bảng lương chưa có nhân sự.");
      if (active) {
        const queued = active.targets as Target[];
        const added = [...targets.values()].filter(({ employeeId }) => !queued.some(target => target.employeeId === employeeId));
        return added.length ? tx.payrollCalculationRun.update({ where: { id: active.id },
          data: { targets: [...queued, ...added], total: queued.length + added.length } }) : active;
      }
      const created = await tx.payrollCalculationRun.create({ data: {
        payrollCycleId: id, requestedById: user.account!.id, targets: [...targets.values()], total: targets.size
      } });
      await tx.auditLog.create({ data: { ...this.audit.contextFields(), actorAccountId: user.account!.id,
        actorId: user.account!.employeeId, entityType: "PayrollCycle", entityId: id,
        action: "payroll_cycle.recalculate.request", afterValue: { runId: created.id, count: targets.size } } });
      return created;
    });
    // Re-adding the same job also repairs a request interrupted between DB commit and enqueue.
    if (run.status === "queued") {
      try { await this.queue.add(PAYROLL_CALCULATION_QUEUE, "recalculate", { runId: run.id }, { jobId: run.id }); }
      catch {
        await this.prisma.payrollCalculationRun.updateMany({ where: { id: run.id, status: "queued" },
          data: { status: "failed", finishedAt: new Date(), errors: [{ employeeId: "", code: "queue" }] } });
        throw new ServiceUnavailableException(labels.queue);
      }
    }
    return { id: run.id, status: run.status, total: run.total };
  }

  async latest(user: AuthenticatedUser, id: string) {
    const scope = await this.scopes.resolve(user, ["permission.payroll.manage"]);
    if (!await coversPayrollCycle(this.prisma, id, scope, this.scopes)) throw new NotFoundException("Không tìm thấy bảng lương trong phạm vi được phép.");
    const run = await this.prisma.payrollCalculationRun.findFirst({ where: { payrollCycleId: id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    if (!run) return null;
    const errors = run.errors as Failure[];
    const people = errors.length ? await this.prisma.employee.findMany({ where: { id: { in: errors.map(row => row.employeeId) } }, select: { id: true, code: true, fullName: true } }) : [];
    const names = new Map(people.map(person => [person.id, `${person.code} – ${person.fullName}`]));
    return { id: run.id, status: run.status, total: run.total, completed: run.completed,
      progress: run.total ? Math.floor(run.completed * 100 / run.total) : 0,
      createdAt: run.createdAt, finishedAt: run.finishedAt,
      errors: errors.map(error => ({ employee: names.get(error.employeeId) ?? "Bảng lương", message: labels[error.code] ?? labels.system })) };
  }

  async run(id: string) {
    const run = await this.prisma.payrollCalculationRun.findUnique({ where: { id } });
    if (!run || ["completed", "failed"].includes(run.status)) return;
    const processed = new Set(run.processed as string[]);
    const errors = [...run.errors as Failure[]];
    const fresh = new Set<string>();
    let stopped = false;
    await this.prisma.payrollCalculationRun.update({ where: { id }, data: { status: "running", startedAt: run.startedAt ?? new Date() } });
    try {
      for (let target = await this.nextTarget(run, processed); target; target = await this.nextTarget(run, processed)) {
        // Do not trust saved permission snapshots or a token put in a queue.
        const user = await this.principal(run.requestedById, run.createdAt);
        const scope = await this.scopes.resolve(user, ["permission.payroll.manage"]);
        if (!await coversPayrollCycle(this.prisma, run.payrollCycleId, scope, this.scopes)) throw new ForbiddenException();
        if (!fresh.has(target.employeeId)) {
          const waiting = (await this.targets(id)).map(({ employeeId }) => employeeId).filter((employeeId) => !processed.has(employeeId));
          try { await this.calculations.refreshSource(user, run.payrollCycleId, waiting); }
          catch (error) {
            if (!(error instanceof HttpException)) throw error;
            stopped = true;
            errors.push({ employeeId: "", code: [403, 404].includes(error.getStatus()) ? "attendance" : "source" });
            break;
          }
          for (const employeeId of waiting) fresh.add(employeeId);
        }
        try {
          await this.calculations.calculate(user, run.payrollCycleId, { employeeId: target.employeeId,
            ...(target.revision && { expectedRevision: target.revision }) }, id);
        } catch (error) {
          if (!(error instanceof HttpException)) throw error;
          const code = ({ 400: "inputs", 403: "access", 404: "missing", 409: "source" } as Record<number, string>)[error.getStatus()] ?? "system";
          errors.push({ employeeId: target.employeeId, code });
        }
        processed.add(target.employeeId);
        await this.prisma.payrollCalculationRun.update({ where: { id }, data: { processed: [...processed], completed: processed.size, errors } });
      }
    } catch (error) {
      if (!(error instanceof HttpException)) throw error; // transient infrastructure failures are retried by BullMQ
      stopped = true;
      errors.push({ employeeId: "", code: error.getStatus() === 403 ? "access" : "system" });
    }
    const late = await this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "PayrollCycle" WHERE "id" = ${run.payrollCycleId} FOR UPDATE`;
      const { targets } = await tx.payrollCalculationRun.findUniqueOrThrow({ where: { id }, select: { targets: true } });
      if (!stopped && (targets as Target[]).some(({ employeeId }) => !processed.has(employeeId))) return true;
      await tx.payrollCalculationRun.update({ where: { id }, data: {
        status: errors.length ? "failed" : "completed", completed: processed.size, errors, finishedAt: new Date()
      } });
      await tx.auditLog.create({ data: { actorAccountId: run.requestedById, entityType: "PayrollCycle", entityId: run.payrollCycleId,
        action: "payroll_cycle.recalculate", afterValue: { runId: id, count: processed.size - errors.filter(error => error.employeeId).length, failed: errors.length } } });
      return false;
    });
    if (late) await this.run(id);
  }

  // Read again for every person: people may join the payroll while it is being calculated.
  private async nextTarget(run: { id: string }, processed: Set<string>) {
    return (await this.targets(run.id)).find(({ employeeId }) => !processed.has(employeeId));
  }

  private async targets(id: string) {
    const { targets } = await this.prisma.payrollCalculationRun.findUniqueOrThrow({ where: { id }, select: { targets: true } });
    return targets as Target[];
  }

  async fail(id: string) {
    await this.prisma.payrollCalculationRun.updateMany({ where: { id, status: { in: ["queued", "running"] } },
      data: { status: "failed", finishedAt: new Date(), errors: [{ employeeId: "", code: "system" }] } });
  }

  private async principal(id: string, requestedAt: Date): Promise<AuthenticatedUser> {
    const account = await this.prisma.userAccount.findUnique({ where: { id }, select: {
      id: true, keycloakUserId: true, email: true, displayName: true, accountStatus: true, adminRole: true,
      sessionsRevokedAt: true, employee: { select: { id: true } }
    } });
    if (!account || account.accountStatus !== "active" || (account.sessionsRevokedAt && account.sessionsRevokedAt > requestedAt)) throw new ForbiddenException();
    const grants = await this.scopes.grantsFor(id);
    const effectivePermissionKeys = grants.map(grant => grant.key);
    if (account.adminRole !== "system_admin" && !effectivePermissionKeys.includes("permission.payroll.manage")) throw new ForbiddenException();
    return { sub: account.keycloakUserId, roles: [], claims: {}, account: { id: account.id,
      email: account.email, displayName: account.displayName, accountStatus: account.accountStatus,
      adminRole: account.adminRole, employeeId: account.employee?.id ?? null, effectivePermissionKeys } };
  }
}
