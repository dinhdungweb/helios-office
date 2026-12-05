import { Injectable, Logger, OnModuleInit, OnApplicationShutdown } from "@nestjs/common";
import { PrismaService } from "../common/prisma/prisma.service";
import { AttendanceCalculationService } from "../modules/attendance/attendance-calculation.service";
import { addDays, localDate } from "../modules/attendance/engine/zoned-time";
import { effectivePlanDay, planPersonSelect } from "../modules/shifts/assignment-plan";
import { loadAssignmentPlans } from "../modules/shifts/assignment-plan-loader";
// Mobile auto-attendance is calculated after the actual shift end, including days without logs.
// Idempotent figures and locked-period checks live in AttendanceCalculationService.
@Injectable()
export class AssignmentAutoAttendanceScheduler implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger("AssignmentAutoAttendance");
  private timers: NodeJS.Timeout[] = []; private running = false;
  constructor(private readonly prisma: PrismaService, private readonly calculation: AttendanceCalculationService) {}
  onModuleInit() { this.timers.push(setTimeout(() => void this.run(), 30_000), setInterval(() => void this.run(), 5 * 60_000)); }
  onApplicationShutdown() { this.timers.forEach(clearTimeout); }
  async run() {
    if (this.running) return; this.running = true;
    try {
      const today = localDate(Date.now(), await this.calculation.timezone()); const from = addDays(today, -1);
      const plans = await loadAssignmentPlans(this.prisma, from, today);
      if (!plans.length) return;
      const people = await this.prisma.employee.findMany({ select: planPersonSelect, where: { startDate: { lte: new Date(`${today}T23:59:59Z`) }, OR: [{ endDate: null }, { endDate: { gte: new Date(`${from}T00:00:00Z`) } }] } });
      const ids = people.filter(person => [from,today].some(date => effectivePlanDay(plans, person, date, today)?.autoAttendance)).map(p => p.id);
      if (ids.length) await this.calculation.recalculate({ from, to: today, employeeIds: ids, source: "recalculation" });
    } catch (e) { this.logger.warn(e instanceof Error ? e.message : "Auto attendance failed"); }
    finally { this.running = false; }
  }
}
