import { BadRequestException, Injectable } from "@nestjs/common";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { monthBounds } from "./attendance-period.service";
import { AttendanceRecalcService } from "./attendance-recalc.service";
import { addDays, zonedInstant } from "./engine/zoned-time";
import { ATTENDANCE_READ_PERMISSIONS } from "./automatic-attendance.permissions";

// AT-40 "Lịch sử Chấm công" (1Office side panel): who did what to a month's timesheet, newest first.
// Month-level actions (chốt, chốt đơn, import) for everyone who can read timesheets; changes to a
// person's day or confirmation only for people inside the reader's data scope.

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const LIMIT = 100;

export type HistoryEntry = {
  id: string;
  at: string;
  actor: string;
  action: string;
  label: string;
  detail: string | null;
  tone: "info" | "warning" | "danger";
};

const LABELS: Record<string, { label: string; tone: HistoryEntry["tone"] }> = {
  "attendance_period.lock": { label: "đã chốt bảng chấm công", tone: "danger" },
  "attendance_period.unlock": { label: "đã mở chốt bảng chấm công", tone: "warning" },
  "attendance_period.requests_lock": { label: "đã chốt đơn", tone: "danger" },
  "attendance_period.requests_unlock": { label: "đã mở chốt đơn", tone: "warning" },
  "attendance_period.requests_auto_lock": { label: "đã tự động chốt đơn", tone: "danger" },
  "attendance.import_workdays": { label: "đã import công ngày", tone: "info" },
  "attendance.import_punches": { label: "đã import chốt vân tay", tone: "info" },
  "attendance.import_punch_logs": { label: "đã import log vân tay", tone: "info" },
  "attendance.import_overtime": { label: "đã import số giờ làm thêm", tone: "info" },
  "attendance.import_day_fields": { label: "đã import thông số công theo ngày", tone: "info" },
  "attendance.adjust": { label: "đã sửa công", tone: "info" },
  "attendance.adjust_revoke": { label: "đã bỏ sửa tay", tone: "warning" },
  "attendance_confirmation.confirm": { label: "đã xác nhận công", tone: "info" },
  "attendance_confirmation.feedback": { label: "đã phản hồi bảng công", tone: "warning" },
  "attendance_confirmation.resolve": { label: "đã xử lý phản hồi bảng công", tone: "info" }
};

const viDate = (date: string) => date.split("-").reverse().join("/");
const record = (value: unknown) => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});

@Injectable()
export class AttendanceHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService
  ) {}

  async month(user: AuthenticatedUser, month: string) {
    if (!MONTH.test(month)) throw new BadRequestException("Tháng phải có dạng YYYY-MM.");
    const scope = await this.scopes.resolve(user, ATTENDANCE_READ_PERMISSIONS);
    const { from, to } = monthBounds(month);
    const [periodLogs, dayLogs, confirmationLogs] = await Promise.all([
      this.prisma.auditLog.findMany({ where: { entityType: "AttendancePeriod", entityId: month, action: { in: Object.keys(LABELS) } }, orderBy: { createdAt: "desc" }, take: LIMIT }),
      // A day is changed after it starts, so older entries cannot belong to this month.
      this.prisma.auditLog.findMany({ where: { entityType: "AttendanceDay", action: { in: ["attendance.adjust", "attendance.adjust_revoke"] }, createdAt: { gte: new Date(`${from}T00:00:00.000Z`) } }, orderBy: { createdAt: "desc" }, take: LIMIT * 5 }),
      this.prisma.auditLog.findMany({ where: { entityType: "AttendanceConfirmation", entityId: { endsWith: `:${month}` } }, orderBy: { createdAt: "desc" }, take: LIMIT })
    ]);

    const days = dayLogs.length
      ? await this.prisma.attendanceDay.findMany({
        where: { id: { in: [...new Set(dayLogs.map((log) => log.entityId))] }, workDate: { gte: new Date(`${from}T00:00:00.000Z`), lte: new Date(`${to}T00:00:00.000Z`) }, employee: this.scopes.employeeWhere(scope) },
        select: { id: true, workDate: true, employeeId: true }
      })
      : [];
    const dayById = new Map(days.map((day) => [day.id, day]));
    const confirmationPeople = confirmationLogs.map((log) => log.entityId.split(":")[0]);
    const visibleConfirmations = confirmationPeople.length
      ? new Set((await this.prisma.employee.findMany({ where: { AND: [this.scopes.employeeWhere(scope), { id: { in: confirmationPeople } }] }, select: { id: true } })).map((person) => person.id))
      : new Set<string>();

    const logs = [
      ...periodLogs,
      ...dayLogs.filter((log) => dayById.has(log.entityId)),
      ...confirmationLogs.filter((log) => visibleConfirmations.has(log.entityId.split(":")[0]))
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, LIMIT);

    const peopleIds = new Set<string>();
    for (const log of logs) {
      if (log.actorId) peopleIds.add(log.actorId);
      const day = dayById.get(log.entityId);
      if (day) peopleIds.add(day.employeeId);
      if (log.entityType === "AttendanceConfirmation") peopleIds.add(log.entityId.split(":")[0]);
    }
    const accountIds = logs.map((log) => log.actorAccountId).filter((id): id is string => Boolean(id));
    const [people, accounts] = await Promise.all([
      peopleIds.size ? this.prisma.employee.findMany({ where: { id: { in: [...peopleIds] } }, select: { id: true, code: true, fullName: true } }) : [],
      accountIds.length ? this.prisma.userAccount.findMany({ where: { id: { in: [...new Set(accountIds)] } }, select: { id: true, displayName: true, employee: { select: { fullName: true } } } }) : []
    ]);
    const person = new Map(people.map((item) => [item.id, item]));
    // Jobs (imports) only know the account: name it by its linked employee, like logs that carry actorId.
    const account = new Map(accounts.map((item) => [item.id, item.employee?.fullName ?? item.displayName]));
    const who = (id: string) => { const item = person.get(id); return item ? `${item.code} - ${item.fullName}` : "nhân sự"; };

    const items: HistoryEntry[] = logs.map((log) => {
      const meta = LABELS[log.action] ?? { label: log.action, tone: "info" as const };
      const after = record(log.afterValue);
      let detail: string | null = null;
      const day = dayById.get(log.entityId);
      if (day) detail = `Nhân sự: ${who(day.employeeId)} · ngày ${viDate(day.workDate.toISOString().slice(0, 10))}${typeof after.reason === "string" ? ` · ${after.reason}` : ""}`;
      else if (log.entityType === "AttendanceConfirmation") detail = `Nhân sự: ${who(log.entityId.split(":")[0])}${typeof after.feedback === "string" && after.feedback ? ` · ${after.feedback}` : ""}`;
      else if (log.action === "attendance.import_workdays") detail = `${Number(after.people ?? 0)} nhân sự, ${Number(after.days ?? 0)} ngày công`;
      else if (log.action === "attendance.import_punches" || log.action === "attendance.import_overtime") detail = `${Number(after.people ?? 0)} nhân sự, ${Number(after.days ?? 0)} ngày`;
      else if (log.action === "attendance.import_day_fields") detail = `${(after.employeeIds as unknown[] | undefined)?.length ?? 0} nhân sự, ${Number(after.days ?? 0)} ngày`;
      else if (log.action === "attendance.import_punch_logs") detail = `${Number(after.created ?? 0)} lượt chấm mới, ${Number(after.duplicated ?? 0)} lượt trùng bỏ qua`;
      else if (log.action === "attendance_period.unlock" && typeof after.reason === "string") detail = `Lý do: ${after.reason}`;
      else if (log.action === "attendance_period.lock" && typeof after.note === "string" && after.note) detail = `Ghi chú: ${after.note}`;
      return {
        id: log.id,
        at: log.createdAt.toISOString(),
        actor: (log.actorId && person.get(log.actorId)?.fullName) || (log.actorAccountId && account.get(log.actorAccountId)) || "Hệ thống",
        action: log.action,
        label: meta.label,
        detail,
        tone: meta.tone
      };
    });
    return { month, items };
  }
}

// AT-40 "Thêm người" (1Office): the company board lists everyone employed in the month; this
// calculates the days of those who have none yet (new hires, people moved into scope), so their
// row fills in instead of staying blank until the next recalculation.
@Injectable()
export class AttendanceBoardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly calculation: AttendanceCalculationService,
    private readonly recalc: AttendanceRecalcService
  ) {}

  async addPeople(user: AuthenticatedUser, month: string, permissions: readonly string[]) {
    if (!MONTH.test(month)) throw new BadRequestException("Tháng phải có dạng YYYY-MM.");
    const scope = await this.scopes.resolve(user, [...permissions]);
    const timeZone = await this.calculation.timezone();
    const { from, to } = monthBounds(month);
    const people = await this.prisma.employee.findMany({
      where: { AND: [
        this.scopes.employeeWhere(scope),
        { startDate: { lt: new Date(zonedInstant(addDays(to, 1), 0, timeZone)) } },
        { OR: [{ endDate: null }, { endDate: { gte: new Date(zonedInstant(from, 0, timeZone)) } }] },
        { attendanceDays: { none: { workDate: { gte: new Date(`${from}T00:00:00.000Z`), lte: new Date(`${to}T00:00:00.000Z`) } } } }
      ] },
      select: { id: true }
    });
    if (people.length === 0) return { added: 0, job: null };
    const job = await this.recalc.request({ from, to, employeeIds: people.map((person) => person.id), reason: "manual", requestedById: user.account?.employeeId ?? undefined });
    return { added: job ? people.length : 0, job };
  }
}
