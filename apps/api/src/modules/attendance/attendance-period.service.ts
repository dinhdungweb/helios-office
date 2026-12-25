import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { AttendancePeriodStatus, Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { addDays, localDate } from "./engine/zoned-time";

// Attendance periods (AT-17, design §8): a locked month cannot change any more. Manual changes and
// schedule edits are refused, and recalculations skip its days. Locking also stamps the payroll
// cycles that cover the month.

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

function monthLabel(month: string) {
  return `${Number(month.slice(5, 7))}/${month.slice(0, 4)}`;
}

export function monthBounds(month: string) {
  const from = `${month}-01`;
  return { from, to: addDays(`${addDays(from, 31).slice(0, 7)}-01`, -1) };
}

// AT-41 "Chốt đơn tự động": the latest month whose last day is at least `afterDays` days before today.
export function dueRequestsLockMonth(today: string, afterDays: number) {
  const next = addDays(addDays(today, -afterDays), 1);
  return addDays(`${next.slice(0, 7)}-01`, -1).slice(0, 7);
}

@Injectable()
export class AttendancePeriodService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  async lockedMonths(months: string[]) {
    if (months.length === 0) return new Set<string>();
    const rows = await this.prisma.attendancePeriod.findMany({
      where: { month: { in: [...new Set(months)] }, status: AttendancePeriodStatus.locked },
      select: { month: true }
    });
    return new Set(rows.map((row) => row.month));
  }

  // Refuses a change touching any date (YYYY-MM-DD) of a locked month.
  async assertOpen(dates: string[]) {
    const locked = [...(await this.lockedMonths(dates.map((date) => date.slice(0, 7))))].sort();
    if (locked.length > 0) {
      throw new ConflictException(`Kỳ công tháng ${locked.map(monthLabel).join(", ")} đã chốt. Mở chốt kỳ công trước khi thay đổi.`);
    }
  }

  // Every month from `from` to `to` (YYYY-MM-DD), for range checks.
  async assertRangeOpen(from: string, to: string) {
    const months: string[] = [];
    for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = addDays(`${month}-01`, 31).slice(0, 7)) months.push(month);
    await this.assertOpen(months.map((month) => `${month}-01`));
  }

  async view(month: string) {
    this.checkMonth(month);
    const period = await this.prisma.attendancePeriod.findUnique({ where: { month } });
    if (!period) {
      return { month, status: AttendancePeriodStatus.open, lockedAt: null, lockedBy: null, note: null, unlockedAt: null, unlockedBy: null, unlockReason: null, confirmationOpen: false, requestsLockedAt: null, requestsLockedBy: null };
    }

    const names = await this.names([period.lockedById, period.unlockedById, period.requestsLockedById]);
    return {
      month,
      status: period.status,
      lockedAt: period.lockedAt,
      lockedBy: period.lockedById ? names.get(period.lockedById) ?? null : null,
      note: period.note,
      unlockedAt: period.unlockedAt,
      unlockedBy: period.unlockedById ? names.get(period.unlockedById) ?? null : null,
      unlockReason: period.unlockReason,
      confirmationOpen: Boolean(period.confirmationOpenedAt),
      requestsLockedAt: period.requestsLockedAt,
      requestsLockedBy: period.requestsLockedById ? names.get(period.requestsLockedById) ?? null : period.requestsLockedAt ? "Hệ thống (tự động)" : null
    };
  }

  // AT-40 "Chốt đơn" (1Office): while set, nobody creates or edits attendance requests for days of the
  // month; requests already sent can still be approved. Separate from the month lock (Chốt).
  async setRequestsLock(user: AuthenticatedUser, month: string, locked: boolean) {
    this.checkMonth(month);
    const before = await this.prisma.attendancePeriod.findUnique({ where: { month } });
    if (Boolean(before?.requestsLockedAt) === locked) {
      throw new ConflictException(locked ? `Đơn từ tháng ${monthLabel(month)} đã chốt rồi.` : `Đơn từ tháng ${monthLabel(month)} đang mở.`);
    }
    const data = locked ? { requestsLockedAt: new Date(), requestsLockedById: this.actor(user) } : { requestsLockedAt: null, requestsLockedById: null };
    await this.prisma.attendancePeriod.upsert({ where: { month }, create: { month, ...data }, update: data });
    await this.writeAudit(locked ? "attendance_period.requests_lock" : "attendance_period.requests_unlock", month,
      before ? { requestsLockedAt: before.requestsLockedAt } : null, { requestsLocked: locked }, user.account?.employeeId ?? undefined);
    return this.view(month);
  }

  // AT-41: with "Chốt đơn từ: Tự động", lock requests of the month that ended N days ago. Runs from the
  // worker; once HR has reopened a month by hand it is left alone.
  async autoLockRequests(now = new Date()) {
    const policy = await this.prisma.attendancePolicy.findUnique({ where: { id: "default" }, select: { timezone: true, requestsLockMode: true, requestsLockAfterDays: true } });
    if (!policy || policy.requestsLockMode !== "auto") return null;
    const month = dueRequestsLockMonth(localDate(now.getTime(), policy.timezone), policy.requestsLockAfterDays);
    const current = await this.prisma.attendancePeriod.findUnique({ where: { month }, select: { requestsLockedAt: true } });
    if (current?.requestsLockedAt) return null;
    const reopened = await this.prisma.auditLog.findFirst({ where: { entityType: "AttendancePeriod", entityId: month, action: "attendance_period.requests_unlock" }, select: { id: true } });
    if (reopened) return null;
    await this.prisma.attendancePeriod.upsert({ where: { month }, create: { month }, update: {} });
    // Only one worker wins the update, so the audit is written once.
    const { count } = await this.prisma.attendancePeriod.updateMany({ where: { month, requestsLockedAt: null }, data: { requestsLockedAt: now, requestsLockedById: null } });
    if (count === 0) return null;
    await this.writeAudit("attendance_period.requests_auto_lock", month, { requestsLockedAt: null }, { requestsLocked: true, afterDays: policy.requestsLockAfterDays });
    return month;
  }

  async lock(user: AuthenticatedUser, month: string, note?: string) {
    this.checkMonth(month);
    const before = await this.prisma.attendancePeriod.findUnique({ where: { month } });
    if (before?.status === AttendancePeriodStatus.locked) throw new ConflictException(`Kỳ công tháng ${monthLabel(month)} đã chốt rồi.`);

    const actor = this.actor(user);
    const now = new Date();
    const { from, to } = monthBounds(month);
    const pending = await this.prisma.attendanceRecalcJob.findFirst({
      where: { reason: "hand_punch", status: { in: ["queued", "running"] },
        from: { lte: new Date(to) }, to: { gte: new Date(from) } },
      select: { id: true }
    });
    if (pending) throw new ConflictException("Đang tính lại công sau khi cập nhật chốt vân tay. Chờ tính xong trước khi chốt kỳ.");
    await this.prisma.$transaction([
      this.prisma.attendancePeriod.upsert({
        where: { month },
        create: { month, status: AttendancePeriodStatus.locked, lockedAt: now, lockedById: actor, note: note?.trim() || null },
        update: { status: AttendancePeriodStatus.locked, lockedAt: now, lockedById: actor, note: note?.trim() || null }
      }),
      // Payroll cycles that cover any part of the month now read locked attendance.
      this.prisma.payrollCycle.updateMany({
        where: { periodStart: { lte: new Date(`${to}T23:59:59.999Z`) }, periodEnd: { gte: new Date(`${from}T00:00:00.000Z`) } },
        data: { lockedAttendanceAt: now }
      })
    ]);
    await this.writeAudit("attendance_period.lock", month, before, { status: "locked", note: note ?? null }, user.account?.employeeId ?? undefined);
    return this.view(month);
  }

  async unlock(user: AuthenticatedUser, month: string, reason: string) {
    this.checkMonth(month);
    if (!reason?.trim() || reason.trim().length < 3) throw new BadRequestException("Nhập lý do mở chốt.");
    const before = await this.prisma.attendancePeriod.findUnique({ where: { month } });
    if (before?.status !== AttendancePeriodStatus.locked) throw new ConflictException(`Kỳ công tháng ${monthLabel(month)} đang mở.`);

    const { from, to } = monthBounds(month);
    await this.prisma.$transaction([
      this.prisma.attendancePeriod.update({
        where: { month },
        data: { status: AttendancePeriodStatus.open, unlockedAt: new Date(), unlockedById: this.actor(user), unlockReason: reason.trim() }
      }),
      this.prisma.payrollCycle.updateMany({
        where: { periodStart: { lte: new Date(`${to}T23:59:59.999Z`) }, periodEnd: { gte: new Date(`${from}T00:00:00.000Z`) } },
        data: { lockedAttendanceAt: null }
      })
    ]);
    await this.writeAudit("attendance_period.unlock", month, before, { status: "open", reason: reason.trim() }, user.account?.employeeId ?? undefined);
    return this.view(month);
  }

  private checkMonth(month: string) {
    if (!MONTH.test(month)) throw new BadRequestException("Tháng phải có dạng YYYY-MM.");
  }

  // Employee id, or the account id for an account without an employee profile.
  private actor(user: AuthenticatedUser) {
    return user.account?.employeeId ?? user.account?.id ?? null;
  }

  private async names(ids: Array<string | null>) {
    const wanted = ids.filter((id): id is string => Boolean(id));
    if (wanted.length === 0) return new Map<string, string>();
    const [people, accounts] = await Promise.all([
      this.prisma.employee.findMany({ where: { id: { in: wanted } }, select: { id: true, fullName: true } }),
      this.prisma.userAccount.findMany({ where: { id: { in: wanted } }, select: { id: true, displayName: true } })
    ]);
    return new Map([...accounts.map((account) => [account.id, account.displayName] as const), ...people.map((person) => [person.id, person.fullName] as const)]);
  }

  private async writeAudit(action: string, entityId: string, before: unknown, after: unknown, actorId?: string) {
    const json = (value: unknown) => (value === null ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId, action, entityType: "AttendancePeriod", entityId, beforeValue: json(before), afterValue: json(after) }
    });
  }
}
