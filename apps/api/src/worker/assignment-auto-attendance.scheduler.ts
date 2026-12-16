import { Injectable, Logger, OnModuleInit, OnApplicationShutdown } from "@nestjs/common";
import { PrismaService } from "../common/prisma/prisma.service";
import { AttendanceCalculationService } from "../modules/attendance/attendance-calculation.service";
import { addDays, localDate } from "../modules/attendance/engine/zoned-time";
import { effectivePlanDay, planPersonSelect } from "../modules/shifts/assignment-plan";
import { loadAssignmentPlans } from "../modules/shifts/assignment-plan-loader";
// Configured and mobile auto-attendance are calculated after the actual shift end, including days without logs.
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
      const start = new Date(`${from}T00:00:00Z`), end = new Date(`${today}T00:00:00Z`);
      const [plans, rules, autoShifts] = await Promise.all([
        loadAssignmentPlans(this.prisma, from, today),
        this.prisma.automaticAttendanceRule.findMany({ where:{AND:[
          {OR:[{startDate:null},{startDate:{lte:end}}]},
          {OR:[{endDate:null},{endDate:{gte:start}}]}
        ]},select:{employeeId:true} }),
        this.prisma.shift.findMany({where:{status:"active",OR:[{autoAttendance:true},{autoCheckoutPositionIds:{isEmpty:false}},{autoCheckoutLevelIds:{isEmpty:false}}]},select:{id:true,autoDetect:true}})
      ]);
      if (!plans.length && !rules.length && !autoShifts.length) return;
      const automaticIds=new Set(rules.map(rule=>rule.employeeId)), shiftIds=new Set(autoShifts.map(shift=>shift.id));
      let defaults=new Set<string>(), assigned=new Set<string>(), companyDefault=false;
      if(autoShifts.length){
        const [departments, assignments, policy]=await Promise.all([
          this.prisma.department.findMany({where:{defaultShiftId:{in:[...shiftIds]}},select:{id:true}}),
          this.prisma.shiftAssignment.findMany({where:{date:{gte:start,lte:end},shiftId:{in:[...shiftIds]}},select:{employeeId:true}}),
          this.calculation.getPolicy()
        ]);
        defaults=new Set(departments.map(department=>department.id));
        assigned=new Set(assignments.map(assignment=>assignment.employeeId));
        companyDefault=Boolean(policy.defaultShiftId&&shiftIds.has(policy.defaultShiftId));
      }
      const people = await this.prisma.employee.findMany({ select: planPersonSelect, where: { startDate: { lte: new Date(`${today}T23:59:59Z`) }, OR: [{ endDate: null }, { endDate: { gte: new Date(`${from}T00:00:00Z`) } }] } });
      const detected=autoShifts.some(shift=>shift.autoDetect);
      const ids = people.filter(person => automaticIds.has(person.id)||assigned.has(person.id)||defaults.has(person.departmentId)||companyDefault||detected||
        [from,today].some(date=>{const plan=effectivePlanDay(plans,person,date,today);return plan?.autoAttendance||plan?.shiftIds.some(id=>shiftIds.has(id));})).map(p=>p.id);
      if (ids.length) await this.calculation.recalculate({ from, to: today, employeeIds: ids, source: "recalculation" });
    } catch (e) { this.logger.warn(e instanceof Error ? e.message : "Auto attendance failed"); }
    finally { this.running = false; }
  }
}
