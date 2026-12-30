import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { localDate } from "../attendance/engine/zoned-time";
import { personalMonthViewable } from "../attendance/personal-timesheet-access";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeFieldsService } from "../employee-fields/employee-fields.service";
import { ownEmployeeId } from "./my-profile.service";

const day = (date: Date) => date.toISOString().slice(0, 10);

export function workPerformance(tasks: { status: string; finishedAt: Date | null; dueAt: Date | null }[]) {
  const totals = { early: 0, onTime: 0, late: 0, unfinished: 0 };
  for (const t of tasks) {
    if (t.status !== "done" || !t.finishedAt) totals.unfinished++;
    else if (t.dueAt && t.finishedAt > t.dueAt) totals.late++;
    else if (
      t.dueAt &&
      localDate(t.finishedAt.getTime(), "Asia/Ho_Chi_Minh") < localDate(t.dueAt.getTime(), "Asia/Ho_Chi_Minh")
    )
      totals.early++;
    else totals.onTime++;
  }
  return totals;
}

// Only read explicitly saved numeric fields visible to this employee. A missing balance
// is different from a confirmed zero. Do not infer debts from disciplinary amounts.
export function profileFigures(
  fields: { id: string; name: string }[],
  values: { fieldId: string; value: unknown; version: number }[],
) {
  const amounts = new Map<string, number>();
  for (const field of fields) {
    const record = values.find((v) => v.fieldId === field.id);
    if (
      !record?.version ||
      record.value === null ||
      !["string", "number"].includes(typeof record.value) ||
      !String(record.value).trim()
    )
      continue;
    const value = Number(record.value);
    if (Number.isFinite(value)) amounts.set(field.name.trim(), value);
  }
  return {
    company: amounts.get("Công ty nợ") ?? null,
    employee: amounts.get("Bạn nợ") ?? null,
    assets: amounts.get("Tổng giá trị tài sản") ?? null,
    sales: amounts.get("Tổng doanh số") ?? null,
    roi: amounts.get("Doanh số / lương (ROI)") ?? null,
    skills: [...amounts]
      .filter(([key]) => /^Kỹ năng\s*:/i.test(key))
      .map(([key, score]) => ({ name: key.split(":").slice(1).join(":").trim(), score })),
  };
}

@Injectable()
export class PersonalOverviewService {
  constructor(
    private readonly db: PrismaService,
    private readonly fields: EmployeeFieldsService,
  ) {}

  async load(user: AuthenticatedUser) {
    return this.read(user, ownEmployeeId(user), { attendance: true, sensitive: true });
  }

  // The administrative route resolves both scopes for its selected employee.
  // Never impersonate that employee or look up the operator's own workday.
  async read(user: AuthenticatedUser, employeeId: string, access: { attendance: boolean; sensitive: boolean }) {
    const [policy, courses, assets, tasks, custom] = await Promise.all([
      this.db.attendancePolicy.findUniqueOrThrow({
        where: { id: "default" },
        select: { personalTimesheetMonths: true, timezone: true },
      }),
      this.db.trainingEnrollment.findMany({
        where: { learnerId: employeeId },
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true, course: { select: { title: true, startDate: true, endDate: true } } },
      }),
      this.db.assetAssignment.findMany({
        where: { employeeId, returnedAt: null },
        orderBy: { assignedAt: "desc" },
        select: { id: true, assignedAt: true, asset: { select: { code: true, name: true } } },
      }),
      this.db.workflowRunTask.findMany({
        where: { assigneeIds: { has: employeeId }, status: { in: ["done", "doing"] } },
        select: { status: true, finishedAt: true, dueAt: true },
      }),
      access.sensitive ? this.fields.values(user, employeeId) : { fields: [], values: [] },
    ]);
    const today = localDate(Date.now(), policy.timezone);
    const current = today.slice(0, 7);
    const limit = policy.personalTimesheetMonths;
    const locked =
      access.attendance && limit
        ? await this.db.attendancePeriod.findMany({
            where: { status: "locked", month: { lt: current } },
            select: { month: true },
            orderBy: { month: "desc" },
            take: limit,
          })
        : [];
    const months = new Set(
      locked.filter((p) => personalMonthViewable(p.month, current, limit, true)).map((p) => p.month),
    );
    const allowed = (date: string) => date <= today && (!limit || months.has(date.slice(0, 7)));
    const [days, requests] = access.attendance
      ? await Promise.all([
          this.db.attendanceDay.findMany({
            where: { employeeId, workDate: { lte: new Date(today) } },
            orderBy: { workDate: "desc" },
            select: { workDate: true, workUnits: true, lateMinutes: true, earlyMinutes: true },
          }),
          this.db.request.findMany({
            where: {
              requesterId: employeeId,
              status: "approved",
              type: { in: ["leave", "shift_extension", "overtime"] },
              fromDate: { lte: new Date(today) },
            },
            select: { type: true, fromDate: true, quantity: true },
            orderBy: { fromDate: "desc" },
          }),
        ])
      : ([[], []] as const);
    const attendance = days
      .filter((d) => allowed(day(d.workDate)))
      .map((d) => ({
        date: day(d.workDate),
        units: Number(d.workUnits),
        late: d.lateMinutes,
        early: d.earlyMinutes,
      }));
    const events = requests.flatMap((r) =>
      r.fromDate && allowed(day(r.fromDate))
        ? [
            {
              date: day(r.fromDate),
              type: r.type,
              quantity: Number(r.quantity),
            },
          ]
        : [],
    );
    return {
      current,
      canReadAttendance: access.attendance,
      attendance,
      events,
      courses,
      assets,
      performance: workPerformance(tasks),
      figures: profileFigures(custom.fields, custom.values),
    };
  }
}
