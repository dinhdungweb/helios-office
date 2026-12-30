import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from "@nestjs/common";
import { PrismaService } from "../common/prisma/prisma.service";
import { AttendanceRecalcService } from "../modules/attendance/attendance-recalc.service";
import { civil, employmentWindow } from "../modules/attendance/attendance-coverage";
import { attendanceTemplateBounds } from "../modules/attendance/attendance-template-rules";
import { loadTemplateSubjects } from "../modules/attendance/attendance-template-filter-facts";
import { addDays, localDate, zonedInstant } from "../modules/attendance/engine/zoned-time";
import { EmployeeFieldsService } from "../modules/employee-fields/employee-fields.service";

const interval = 5 * 60_000;
const dailyMinute = 75; // 01:15, company time
type Range = { from: Date; to: Date; employeeIds: unknown };
type Person = { id: string; startDate: Date; endDate: Date | null; attendanceDays: {
  workDate: Date; scheduledEnd?: Date | null; status?: string; flags?: string[];
}[] };
type Batch = { from: string; to: string; employeeIds: string[]; reason: "daily" | "backfill" };

// Revisit yesterday for overnight shifts. Earlier days are only filled when absent.
// Split at every closed or already processed date, even in the middle of a gap.
export function dailyBatches(
  people: Person[], today: string, zone: string, starts: Map<string, string>,
  lockedMonths: Set<string>, blocked: Range[], completed: Range[], now = Date.now(), closingOnly = false
) {
  const yesterday = addDays(today, -1);
  const first = today.slice(0, 7) + "-01";
  const start = yesterday < first ? yesterday : first;
  const batches = new Map<string, Batch>();
  const ranges = (rows: Range[]) => rows.map(row => ({
    from: civil(row.from), to: civil(row.to), ids: Array.isArray(row.employeeIds) ? new Set(row.employeeIds) : null
  }));
  const excluded = ranges(blocked), done = ranges(completed);
  for (const person of people) {
    const window = employmentWindow(person, starts.get(person.id) ?? start, today, zone);
    const existing = new Map(person.attendanceDays.map(day => [civil(day.workDate), day]));
    const covers = (date: string, rows: typeof excluded) =>
      rows.some(row => row.from <= date && date <= row.to && (!row.ids || row.ids.has(person.id)));
    let run: Batch | undefined;
    for (let date = window.first; date <= window.last; date = addDays(date, 1)) {
      if (lockedMonths.has(date.slice(0, 7)) || covers(date, excluded)) continue;
      const day = existing.get(date);
      const end = day?.scheduledEnd?.getTime();
      // Revisit the final endpoint even when the normal daily job ran already.
      // Mixed days keep the worked shift's status and carry the pending flag.
      const closing = end != null && end <= now &&
        (day?.status === "pending" || day?.flags?.includes("shift_pending"));
      if (closingOnly && !closing) continue;
      // Repair results computed by an older worker, never explicit HR decisions.
      const premature = end != null && end > now && (day?.status === "absent" || day?.status === "missing_checkout") &&
        !day.flags?.includes("manual") && !day.flags?.includes("shift_pending") && !day.flags?.includes("missing_mid_punch");
      const reason = closing || premature || (date >= yesterday && !covers(date, done)) ? "daily" : "backfill";
      if (reason === "backfill" && existing.has(date)) continue;
      if (run && run.reason === reason && addDays(run.to, 1) === date) {
        run.to = date;
      } else {
        if (run) append(run);
        run = { from: date, to: date, employeeIds: [person.id], reason };
      }
    }
    if (run) append(run);
  }
  function append(batch: Batch) {
    const key = batch.reason + batch.from + batch.to;
    const current = batches.get(key);
    if (current) current.employeeIds.push(...batch.employeeIds);
    else batches.set(key, batch);
  }
  return [...batches.values()].sort((a, b) => Number(b.reason === "daily") - Number(a.reason === "daily"));
}

@Injectable()
export class AttendanceDailyScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(AttendanceDailyScheduler.name);
  private timer?: NodeJS.Timeout;
  private stopped = false;

  constructor(
    private readonly db: PrismaService,
    private readonly recalc: AttendanceRecalcService,
    private readonly fields: EmployeeFieldsService
  ) {}

  onModuleInit() {
    this.timer = setTimeout(() => void this.run(), Math.min(30_000, interval - Date.now() % interval));
  }

  onApplicationShutdown() {
    this.stopped = true;
    clearTimeout(this.timer);
  }

  private async run() {
    try {
      await this.tick();
    } catch (error) {
      this.logger.error(error instanceof Error ? error.message : String(error));
    } finally {
      if (!this.stopped) this.timer = setTimeout(() => void this.run(), interval - Date.now() % interval);
    }
  }

  // A current board can start in the previous month. Only extend the window for its members.
  private async cycleStarts(today: string) {
    const previous = addDays(today.slice(0, 7) + "-01", -1).slice(0, 7);
    const starts = new Map<string, string>();
    const templates = await this.db.attendanceTemplate.findMany({
      where: { active: true, endNextMonth: true, effectiveFrom: { lte: new Date(today) },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date(today) } }] }
    });
    for (const template of templates) {
      if (template.toDay < Number(today.slice(-2))) continue;
      const { from, to } = attendanceTemplateBounds(previous, template);
      if (from.slice(0, 7) !== previous || to < today) continue;
      const where = await loadTemplateSubjects(this.db, template, from, to, undefined, this.fields);
      for (const { id } of await this.db.employee.findMany({ where, select: { id: true } })) {
        if (from < (starts.get(id) ?? today)) starts.set(id, from);
      }
    }
    return starts;
  }

  async tick(now = Date.now()) {
    // Punch corrections are independent of the daily 01:15 calculation.
    try {
      await this.recalc.recoverHandPunches(new Date(now - interval));
    } catch (error) {
      this.logger.warn(`Attendance hand punch recovery: ${error instanceof Error ? error.message : error}`);
    }
    const policy = await this.db.attendancePolicy.findUnique({ where: { id: "default" }, select: { timezone: true } });
    if (!policy) return;
    const zone = policy.timezone, today = localDate(now, zone);
    const due = zonedInstant(today, dailyMinute, zone);
    if (now < due && !await this.db.attendanceDay.findFirst({
      where: { workDate: { gte: new Date(addDays(today, -1)), lte: new Date(today) },
        scheduledEnd: { lte: new Date(now) }, OR: [{ status: "pending" }, { flags: { has: "shift_pending" } }] },
      select: { id: true }
    })) return;
    const starts = await this.cycleStarts(today);
    const first = today.slice(0, 7) + "-01", yesterday = addDays(today, -1);
    let from = yesterday < first ? yesterday : first;
    for (const date of starts.values()) if (date < from) from = date;
    const overlap = { from: { lte: new Date(today) }, to: { gte: new Date(from) } };
    const select = { from: true, to: true, employeeIds: true };
    // Serialize planning across replicas. Publish claims before running the engine outside the transaction.
    const jobs = await this.db.$transaction(async tx => {
      const [claim] = await tx.$queryRaw<{ locked: boolean }[]>`SELECT pg_try_advisory_xact_lock(570012, 1) AS locked`;
      if (!claim.locked) return [];
      const stale = new Date(now - 2 * 60 * 60_000);
      await tx.attendanceRecalcJob.updateMany({
        where: { reason: { in: ["daily", "backfill"] }, OR: [
          { status: "queued", createdAt: { lt: stale } }, { status: "running", startedAt: { lt: stale } }
        ] },
        data: { status: "failed", error: "Tác vụ tự động đã quá hạn", finishedAt: new Date(now) }
      });
      const months = await tx.attendancePeriod.findMany({ where: { status: "locked",
        month: { gte: from.slice(0, 7), lte: today.slice(0, 7) } }, select: { month: true } });
      const locked = await tx.attendanceTemplatePeriod.findMany({ where: { ...overlap, lockedAt: { not: null } }, select });
      const pending = await tx.attendanceRecalcJob.findMany({ where: { ...overlap, status: { in: ["running", "queued"] } }, select });
      const completed = await tx.attendanceRecalcJob.findMany({
        where: { ...overlap, reason: "daily", status: "done", createdAt: { gte: new Date(due) } }, select
      });
      const people = await tx.employee.findMany({
        where: { startDate: { lt: new Date(zonedInstant(addDays(today, 1), 0, zone)) },
          OR: [{ endDate: null }, { endDate: { gte: new Date(zonedInstant(from, 0, zone)) } }] },
        select: { id: true, startDate: true, endDate: true, attendanceDays: {
          where: { workDate: { gte: new Date(from), lte: new Date(today) } }, select: { workDate: true, status: true, scheduledEnd: true, flags: true }
        } }
      });
      const batches = dailyBatches(people, today, zone, starts, new Set(months.map(m => m.month)), [...locked, ...pending], completed, now, now < due);
      const ids: string[] = [];
      for (const batch of batches) {
        const job = await tx.attendanceRecalcJob.create({ data: {
          ...batch, from: new Date(batch.from), to: new Date(batch.to), createdAt: new Date(now)
        }, select: { id: true } });
        ids.push(job.id);
      }
      return ids;
    }, { timeout: 30_000 });
    for (const id of jobs) {
      try {
        await this.recalc.run(id);
      } catch (error) {
        this.logger.error(`Attendance job ${id}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }
}
