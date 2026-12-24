import { terminationEventId } from "./employee-employment-timeline";
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import type { EmployeeStatus, EmployeeTermination, Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay, COMPANY_TIME_ZONE } from "../approvals/engine/company-day";
import { localDate } from "../attendance/engine/zoned-time";
import { KeycloakAdminService } from "../auth/keycloak-admin.service";
import { writeWorkHistory } from "../work-history/work-history";
import type { ScheduleTerminationDto } from "./employee-lifecycle.dto";

const day = (value: string) => new Date(value + "T00:00:00.000Z");
const iso = (value: Date) => value.toISOString().slice(0, 10);
const pendingTermination = { cancelledAt: null, completedAt: null };

type Actor = { employeeId?: string | null; accountId?: string };
type TerminationSnapshot = {
  employee: { status: EmployeeStatus; endDate: string | null };
  contracts: Array<{ id: string; status: string; terminatedAt: string | null; terminationReason: string | null; terminationNote: string | null }>;
  salary: Array<{ id: string; effectiveTo: string | null }>;
};

@Injectable()
export class EmployeeLifecycleService {
  private readonly logger = new Logger(EmployeeLifecycleService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly keycloak: KeycloakAdminService
  ) {}

  async current(employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: {
        userAccount: { select: { accountStatus: true, adminRole: true } },
        terminations: { where: { cancelledAt: null }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1 }
      }
    });
    if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    const record = employee.terminations[0];
    const account = employee.userAccount;
    return record ? {
      ...this.view(record),
      canLockNow: Boolean(account && account.accountStatus !== "closed" && account.adminRole !== "system_admin" && !record.accountLockedAt && !record.completedAt)
    } : null;
  }

  async schedule(employeeId: string, input: ScheduleTerminationDto, actor: Actor) {
    const record = await this.prisma.$transaction((tx) => this.scheduleIn(tx, employeeId, input, actor));
    return this.view(record);
  }

  async scheduleIn(tx: Prisma.TransactionClient, employeeId: string, input: ScheduleTerminationDto, actor: Actor, requestId?: string) {
    const lastDay = day(input.lastWorkingDate);
    const reason = input.reason.trim();
    if (!Number.isFinite(lastDay.getTime()) || iso(lastDay) !== input.lastWorkingDate || !reason) {
      throw new BadRequestException("Nhập ngày làm việc cuối hợp lệ và lý do nghỉ việc.");
    }

    await this.lockEmployee(tx, employeeId);
    const employee = await tx.employee.findUniqueOrThrow({
      where: { id: employeeId },
      select: { status: true, startDate: true, endDate: true, userAccount: { select: { adminRole: true } } }
    });
    if (input.lastWorkingDate < localDate(employee.startDate.getTime(), COMPANY_TIME_ZONE)) {
      throw new BadRequestException("Ngày làm việc cuối không được trước ngày vào làm.");
    }
    if (employee.status === "resigned" || employee.userAccount?.adminRole === "system_admin") {
      throw new ConflictException("Không thể lên lịch cho hồ sơ đã nghỉ hoặc đang gắn tài khoản quản trị hệ thống.");
    }
    const pending = await tx.employeeTermination.findFirst({ where: { employeeId, ...pendingTermination } });
    if (pending) {
      if (requestId && pending.requestId === requestId) return pending;
      throw new ConflictException("Nhân sự đang có lịch nghỉ việc. Hãy xử lý lịch hiện tại trước.");
    }

    const [contracts, salary] = await Promise.all([
      tx.contract.findMany({
        where: { employeeId, status: "active", startDate: { lte: lastDay }, OR: [{ endDate: null }, { endDate: { gte: lastDay } }] },
        select: { id: true, status: true, terminatedAt: true, terminationReason: true, terminationNote: true }
      }),
      tx.salaryProfile.findMany({
        where: { employeeId, effectiveFrom: { lte: lastDay }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: lastDay } }] },
        select: { id: true, effectiveTo: true }
      })
    ]);
    const snapshot: TerminationSnapshot = {
      employee: { status: employee.status, endDate: employee.endDate?.toISOString() ?? null },
      contracts: contracts.map((contract) => ({ ...contract, terminatedAt: contract.terminatedAt?.toISOString() ?? null })),
      salary: salary.map(({ id, effectiveTo }) => ({ id, effectiveTo: effectiveTo?.toISOString() ?? null }))
    };
    const handover = input.handover?.trim() || null;
    const record = await tx.employeeTermination.create({
      data: { employeeId, requestId, lastWorkingDate: lastDay, reason, handover, snapshot, createdById: actor.employeeId ?? null }
    });
    await tx.employee.update({ where: { id: employeeId }, data: { status: "offboarding", endDate: lastDay } });
    const contractChanges = await tx.contract.updateMany({
      where: { id: { in: contracts.map(({ id }) => id) }, status: "active" },
      data: { status: "terminated", terminatedAt: lastDay, terminationReason: this.contractReason(record), terminationNote: reason }
    });
    const salaryChanges = await tx.salaryProfile.updateMany({
      where: { id: { in: salary.map(({ id }) => id) }, OR: [{ effectiveTo: null }, { effectiveTo: { gt: lastDay } }] },
      data: { effectiveTo: lastDay }
    });
    if (contractChanges.count !== contracts.length || salaryChanges.count !== salary.length) {
      throw new ConflictException("Hợp đồng hoặc hồ sơ lương vừa thay đổi. Hãy thử lại.");
    }
    await writeWorkHistory(tx, {
      employeeId, kind: "termination", effectiveDate: input.lastWorkingDate, title: "Nghỉ việc",
      before: { status: employee.status }, after: { status: "offboarding", endDate: input.lastWorkingDate },
      sourceType: requestId ? "decision" : "profile", sourceId: record.id, note: reason, createdById: actor.employeeId
    });
    await this.writeAudit(tx, "employee.termination_scheduled", record, actor);
    return record;
  }

  async cancel(employeeId: string, reason: string, actor: Actor) {
    if (!reason.trim()) throw new BadRequestException("Nhập lý do hủy lịch nghỉ việc.");
    await this.prisma.$transaction(async (tx) => {
      if (!await this.cancelIn(tx, employeeId, reason.trim(), actor)) {
        throw new NotFoundException("Không có lịch nghỉ việc do HR lập.");
      }
    });
  }

  async cancelIn(tx: Prisma.TransactionClient, employeeId: string, reason: string, actor: Actor, requestId?: string, expectedEventId?: string) {
    await this.lockEmployee(tx, employeeId);
    const record = await tx.employeeTermination.findFirst({
      where: { employeeId, requestId: requestId ?? null, cancelledAt: null },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }]
    });
    if (!record || (expectedEventId && expectedEventId !== terminationEventId(record.id))) return false;
    if (record.completedAt || record.accountLockedAt || record.lastWorkingDate < companyDay()) {
      throw new ConflictException("Lịch nghỉ việc đã có hiệu lực hoặc tài khoản đã khóa. Không thể hủy lịch.");
    }
    const snapshot = record.snapshot as TerminationSnapshot;
    const employee = await tx.employee.updateMany({
      where: { id: employeeId, status: "offboarding", endDate: record.lastWorkingDate },
      data: { status: snapshot.employee.status, endDate: snapshot.employee.endDate }
    });
    if (employee.count !== 1) throw new ConflictException("Hồ sơ đã thay đổi sau khi lên lịch nghỉ việc.");
    for (const contract of snapshot.contracts) {
      const { id, ...previous } = contract;
      const restored = await tx.contract.updateMany({
        where: {
          id, status: "terminated", terminatedAt: record.lastWorkingDate,
          terminationReason: this.contractReason(record), terminationNote: record.reason
        },
        data: previous
      });
      if (restored.count !== 1) throw new ConflictException("Hợp đồng đã thay đổi sau khi lên lịch nghỉ việc.");
    }
    for (const salary of snapshot.salary) {
      const restored = await tx.salaryProfile.updateMany({
        where: { id: salary.id, effectiveTo: record.lastWorkingDate },
        data: { effectiveTo: salary.effectiveTo }
      });
      if (restored.count !== 1) throw new ConflictException("Hồ sơ lương đã thay đổi sau khi lên lịch nghỉ việc.");
    }
    await tx.employeeWorkHistory.deleteMany({ where: { employeeId, kind: "termination", sourceId: record.id } });
    const cancelledAt = new Date();
    await tx.employeeTermination.update({ where: { id: record.id }, data: { cancelledAt } });
    // Legacy schedules and approved requests have only a synthetic timeline entry.
    const linked = await tx.employeeEmploymentEvent.updateMany({
      where: { id: terminationEventId(record.id), employeeId, cancelledAt: null },
      data: { cancelledAt, cancelledById: actor.accountId, cancellationReason: reason }
    });
    if (linked.count) {
      await tx.employeeEmploymentState.update({ where: { employeeId }, data: { version: { increment: 1 } } });
    }
    await this.writeAudit(tx, "employee.termination_cancelled", record, actor, { reason });
    return true;
  }

  async lockNow(employeeId: string, actor: Actor) {
    const record = await this.prisma.$transaction(async (tx) => {
      await this.lockEmployee(tx, employeeId);
      const pending = await tx.employeeTermination.findFirst({ where: { employeeId, ...pendingTermination } });
      if (!pending) throw new ConflictException("Cần lên lịch nghỉ việc trước khi khóa tài khoản.");
      const now = new Date();
      const locked = await this.lockAccount(tx, pending, actor, now);
      await this.removePendingApprovals(tx, pending.employeeId, now);
      return locked;
    });
    await this.syncKeycloak(record);
    return this.view(record);
  }

  // Call only with the employee locked, for an effective, non-cancelled schedule.
  async completeIn(tx: Prisma.TransactionClient, pending: EmployeeTermination, now: Date) {
    const result = await tx.employee.updateMany({
      where: { id: pending.employeeId, status: "offboarding", endDate: pending.lastWorkingDate },
      data: { status: "resigned" }
    });
    if (result.count !== 1) throw new ConflictException("Lịch nghỉ việc không còn khớp hồ sơ.");
    const locked = await this.lockAccount(tx, pending, {}, now);
    await this.removePendingApprovals(tx, pending.employeeId, now);
    await tx.employeeTermination.update({ where: { id: pending.id }, data: { completedAt: now } });
    await this.writeAudit(tx, "employee.termination_completed", pending, {});
    return locked;
  }

  async processDue(now = new Date()) {
    const due = await this.prisma.employeeTermination.findMany({
      where: { ...pendingTermination, lastWorkingDate: { lt: companyDay(now) } },
      orderBy: [{ lastWorkingDate: "asc" }, { id: "asc" }]
    });
    let completed = 0;
    for (const record of due) {
      try {
        const done = await this.prisma.$transaction(async (tx) => {
          await this.lockEmployee(tx, record.employeeId);
          const pending = await tx.employeeTermination.findFirst({ where: { id: record.id, ...pendingTermination } });
          if (!pending) return false;
          await this.completeIn(tx, pending, now);
          return true;
        });
        if (done) completed += 1;
      } catch (error) {
        this.logger.warn(`Could not finalize termination ${record.id}: ${error instanceof Error ? error.message : error}`);
      }
    }

    const unsynced = await this.prisma.employeeTermination.findMany({
      where: { lockedAccountId: { not: null }, keycloakSyncedAt: null },
      orderBy: [{ accountLockedAt: "asc" }, { id: "asc" }]
    });
    for (const record of unsynced) await this.syncKeycloak(record);
    return completed;
  }

  private async lockEmployee(tx: Prisma.TransactionClient, employeeId: string) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`SELECT "id" FROM "Employee" WHERE "id" = ${employeeId} FOR UPDATE`;
    if (!rows.length) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
  }

  private async lockAccount(tx: Prisma.TransactionClient, record: EmployeeTermination, actor: Actor, now: Date) {
    if (record.accountLockedAt) return record;
    const { userAccount: account } = await tx.employee.findUniqueOrThrow({
      where: { id: record.employeeId },
      select: { userAccount: { select: { id: true, adminRole: true, accountStatus: true } } }
    });
    if (!account) {
      if (actor.accountId) throw new ConflictException("Nhân sự chưa có tài khoản để khóa.");
      return record;
    }
    if (account.adminRole === "system_admin" || account.id === actor.accountId) {
      throw new ConflictException("Không thể khóa tài khoản quản trị hệ thống hoặc tài khoản của chính bạn.");
    }
    if (account.accountStatus === "closed") return record;
    const closed = await tx.userAccount.updateMany({
      where: { id: account.id, accountStatus: account.accountStatus, adminRole: { not: "system_admin" } },
      data: { accountStatus: "closed", closedAt: now, sessionsRevokedAt: now }
    });
    if (closed.count !== 1) throw new ConflictException("Tài khoản vừa thay đổi. Hãy thử lại.");
    const updated = await tx.employeeTermination.update({
      where: { id: record.id },
      data: { lockedAccountId: account.id, accountLockedAt: now }
    });
    await this.writeAudit(tx, "employee.termination_account_locked", updated, actor);
    return updated;
  }

  private async removePendingApprovals(tx: Prisma.TransactionClient, employeeId: string, now: Date) {
    const assigned = await tx.approvalAssignee.findMany({
      where: { employeeId, status: "pending", step: { status: "active", request: { status: "pending" } } },
      select: { id: true, step: { select: { requestId: true } } }
    });
    if (!assigned.length) return;
    await tx.approvalAssignee.updateMany({
      where: { id: { in: assigned.map(({ id }) => id) }, status: "pending", step: { status: "active" } },
      data: { status: "cancelled", actedAt: now }
    });
    await tx.request.updateMany({
      where: { id: { in: [...new Set(assigned.map(({ step }) => step.requestId))] }, status: "pending" },
      data: { needsAttention: true, version: { increment: 1 } }
    });
  }

  async syncKeycloak(record: EmployeeTermination) {
    if (!record.lockedAccountId || !record.accountLockedAt || record.keycloakSyncedAt) return;
    try {
      const account = await this.prisma.userAccount.findUnique({
        where: { id: record.lockedAccountId },
        select: { keycloakUserId: true, accountStatus: true, sessionsRevokedAt: true }
      });
      if (account?.accountStatus === "closed" && account.sessionsRevokedAt?.getTime() === record.accountLockedAt.getTime() &&
          !account.keycloakUserId.startsWith("local-")) {
        await this.keycloak.setUserEnabled(account.keycloakUserId, false);
        await this.keycloak.logoutUser(account.keycloakUserId);
      }
      await this.prisma.employeeTermination.update({ where: { id: record.id }, data: { keycloakSyncedAt: new Date() } });
    } catch (error) {
      this.logger.warn(`Could not sync account lock for termination ${record.id}: ${error instanceof Error ? error.message : error}`);
    }
  }

  private contractReason(record: EmployeeTermination) {
    return record.requestId ? "resignation" : "termination_decision";
  }

  private view(record: EmployeeTermination) {
    return {
      id: record.id,
      requestId: record.requestId,
      lastWorkingDate: iso(record.lastWorkingDate),
      reason: record.reason,
      handover: record.handover,
      completedAt: record.completedAt,
      accountLockedAt: record.accountLockedAt,
      canCancel: !record.requestId && !record.accountLockedAt && !record.completedAt && record.lastWorkingDate >= companyDay(),
      canLockNow: !record.accountLockedAt && !record.completedAt
    };
  }

  private async writeAudit(tx: Prisma.TransactionClient, action: string, record: EmployeeTermination, actor: Actor, extra: Prisma.InputJsonObject = {}) {
    await tx.auditLog.create({
      data: {
        ...this.audit.contextFields(), actorId: actor.employeeId ?? undefined,
        ...(actor.accountId ? { actorAccountId: actor.accountId } : {}),
        source: "employee_lifecycle", action, entityType: "Employee", entityId: record.employeeId,
        afterValue: { terminationId: record.id, requestId: record.requestId, lastWorkingDate: iso(record.lastWorkingDate), ...extra }
      }
    });
  }
}
