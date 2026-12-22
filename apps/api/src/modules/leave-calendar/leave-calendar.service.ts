import { holidayApplies, holidayScopeSelect } from "../shifts/holiday-scope";
import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { absencePayloadOf } from "../attendance-requests/absence-request.handler";
import { businessTripPayloadOf } from "../attendance-requests/business-trip-request.handler";
import { addDays, isoWeekday, localDate } from "../attendance/engine/zoned-time";
import type { AuthenticatedUser } from "../auth/auth.types";
import { leavePayloadOf } from "../leave/leave-request.handler";
import { REQUEST_VIEW_PERMISSIONS } from "../requests/requests.service";

const TIME_ZONE = "Asia/Ho_Chi_Minh";
const CALENDAR_TYPES = ["leave", "business_trip", "absence"] as const;
type CalendarType = (typeof CALENDAR_TYPES)[number];

export type CalendarEntry = {
  date: string;
  type: CalendarType;
  status: "pending" | "approved";
  requestId: string;
  code: string;
  // What the cell shows: the leave type, "Công tác <nơi>", "Vắng mặt 14:00–16:00".
  label: string;
  // Days of leave / trip on the date (0.5 = half a day); hours for time out.
  amount: number;
  unit: "day" | "hour";
};

const dbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
const iso = (value: Date) => value.toISOString().slice(0, 10);
const round2 = (value: number) => Math.round(value * 100) / 100;

// The calendar cells of one request: what it covers on each date.
export function entriesOf(request: { id: string; code: string; type: string; status: string; payload: unknown }): CalendarEntry[] {
  const base = { requestId: request.id, code: request.code, status: request.status as CalendarEntry["status"] };
  if (request.type === "leave") {
    const payload = leavePayloadOf(request as never);
    return payload.days.map((day) => ({ ...base, date: day.date, type: "leave" as const, label: payload.leaveTypeName || "Nghỉ", amount: day.units, unit: "day" as const }));
  }
  if (request.type === "business_trip") {
    const payload = businessTripPayloadOf(request as never);
    return payload.days.map((day) => ({ ...base, date: day.date, type: "business_trip" as const, label: `Công tác ${payload.destination}`, amount: day.fromTime || day.toTime ? 0.5 : 1, unit: "day" as const }));
  }
  if (request.type === "absence") {
    const payload = absencePayloadOf(request as never);
    return payload.ranges.map((range) => ({ ...base, date: range.date, type: "absence" as const, label: `Vắng mặt ${range.fromTime}–${range.toTime}`, amount: round2(range.minutes / 60), unit: "hour" as const }));
  }
  return [];
}

// LV-25: who is away in a department over a month — leave, business trips and time out that are
// approved or still waiting. Everyone sees their own department (like 1Office); people with
// permission.requests.view / manage see the departments in their scope. Reasons are not shown.
@Injectable()
export class LeaveCalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService
  ) {}

  async calendar(user: AuthenticatedUser, query: { month?: string; departmentId?: string }) {
    const month = query.month ?? localDate(Date.now(), TIME_ZONE).slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException("Tháng phải có dạng YYYY-MM.");

    const departments = await this.visibleDepartments(user);
    const me = user.account?.employeeId ? await this.prisma.employee.findUnique({ where: { id: user.account.employeeId }, select: { departmentId: true } }) : null;
    const departmentId = query.departmentId ?? me?.departmentId ?? departments[0]?.id;
    if (!departmentId) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự nên chưa có lịch nghỉ phòng ban.");
    if (!departments.some((item) => item.id === departmentId)) throw new ForbiddenException("Bạn không xem được lịch nghỉ của phòng ban này.");

    const first = `${month}-01`;
    const last = addDays(addDays(first, 31).slice(0, 7) + "-01", -1);
    const dates: string[] = [];
    for (let date = first; date <= last; date = addDays(date, 1)) dates.push(date);

    const [employees, requests, holidays] = await Promise.all([
      this.prisma.employee.findMany({
        where: { departmentId, startDate: { lte: dbDate(last) }, OR: [{ endDate: null }, { endDate: { gte: dbDate(first) } }] },
        select: { id: true, code: true, fullName: true, title: true, avatarUrl: true },
        orderBy: { fullName: "asc" }
      }),
      this.prisma.request.findMany({
        where: {
          type: { in: [...CALENDAR_TYPES] },
          status: { in: ["pending", "approved"] },
          requester: { departmentId },
          fromDate: { lte: dbDate(last) },
          toDate: { gte: dbDate(first) }
        },
        select: { id: true, code: true, type: true, status: true, payload: true, requesterId: true }
      }),
      this.prisma.holiday.findMany({ where: { date: { gte: dbDate(first), lte: dbDate(last) } }, select: { date: true, name: true, type: true, ...holidayScopeSelect } })
    ]);

    const byPerson = new Map<string, CalendarEntry[]>();
    for (const request of requests) {
      const entries = entriesOf(request).filter((entry) => entry.date >= first && entry.date <= last);
      byPerson.set(request.requesterId, [...(byPerson.get(request.requesterId) ?? []), ...entries]);
    }
    const holidayOf = new Map(holidays.filter(item => holidayApplies(item, {departmentId})).map((item) => [iso(item.date), item]));

    return {
      month,
      department: departments.find((item) => item.id === departmentId)!,
      departments,
      days: dates.map((date) => ({ date, weekday: isoWeekday(date), holiday: holidayOf.get(date) ? { name: holidayOf.get(date)!.name, type: holidayOf.get(date)!.type } : null })),
      people: employees.map((employee) => {
        const entries = (byPerson.get(employee.id) ?? []).sort((a, b) => a.date.localeCompare(b.date));
        return {
          employee,
          entries,
          totals: {
            leaveDays: round2(entries.filter((entry) => entry.type === "leave" && entry.status === "approved").reduce((sum, entry) => sum + entry.amount, 0)),
            tripDays: round2(entries.filter((entry) => entry.type === "business_trip" && entry.status === "approved").reduce((sum, entry) => sum + entry.amount, 0)),
            pending: new Set(entries.filter((entry) => entry.status === "pending").map((entry) => entry.requestId)).size
          }
        };
      })
    };
  }

  // Own department for everyone; with request-viewing permission, the departments in scope.
  private async visibleDepartments(user: AuthenticatedUser) {
    const account = user.account;
    const all = await this.prisma.department.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
    const own = account?.employeeId ? (await this.prisma.employee.findUnique({ where: { id: account.employeeId }, select: { departmentId: true } }))?.departmentId : null;
    const hr = account && (account.adminRole === "system_admin" || (await this.dataScope.grantsFor(account.id, REQUEST_VIEW_PERMISSIONS)).length > 0);
    if (!hr) return all.filter((item) => item.id === own);
    const scope = await this.dataScope.resolve(user, REQUEST_VIEW_PERMISSIONS);
    if (scope.level === "company") return all;
    const ids = new Set([...(own ? [own] : []), ...scope.departmentIds]);
    return all.filter((item) => ids.has(item.id));
  }
}
