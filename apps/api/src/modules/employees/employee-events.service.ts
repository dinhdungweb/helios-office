import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";
import { addDays } from "../attendance/engine/zoned-time";
import type { AuthenticatedUser } from "../auth/auth.types";

export const EMPLOYEE_EVENTS_PERMISSION = "hr.dashboard.birthdays.view";
const LOOKAHEAD_DAYS = 30;

type EventType = "birthday" | "work_anniversary";
type EmployeeEvent = { employeeId: string; name: string; type: EventType; date: string };

const calendarDate = (date: Date) => date.toISOString().slice(0, 10);

function readBirthDate(profile: Prisma.JsonValue) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return null;

  const value = profile.birthDate;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(value) || !Number.isFinite(Date.parse(value))) return null;
  const day = value.slice(0, 10);
  const parsed = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && calendarDate(parsed) === day ? day : null;
}

function occurrenceInYear(original: string, year: number) {
  const monthDay = original.slice(5);
  if (monthDay === "02-29" && new Date(Date.UTC(year, 1, 29)).getUTCMonth() !== 1) {
    return `${year}-02-28`;
  }
  return `${year}-${monthDay}`;
}

function nextOccurrence(original: string, today: string) {
  const year = Number(today.slice(0, 4));
  const date = occurrenceInYear(original, year);
  return date >= today ? date : occurrenceInYear(original, year + 1);
}

@Injectable()
export class EmployeeEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService
  ) {}

  async upcoming(user: AuthenticatedUser, now = new Date()) {
    const from = companyDay(now);
    const today = calendarDate(from);
    const lastDay = addDays(today, LOOKAHEAD_DAYS - 1);
    const scope = await this.scopes.resolve(user, [EMPLOYEE_EVENTS_PERMISSION]);
    const employees = await this.prisma.employee.findMany({
      where: {
        AND: [
          this.scopes.employeeWhere(scope),
          {
            status: { in: ["active", "onboarding", "offboarding"] },
            startDate: { lt: new Date(addDays(today, 1)) },
            OR: [{ endDate: null }, { endDate: { gte: from } }]
          }
        ]
      },
      select: { id: true, fullName: true, startDate: true, endDate: true, profileData: true }
    });
    const events: EmployeeEvent[] = [];

    for (const employee of employees) {
      const started = calendarDate(employee.startDate);
      const availableUntil = employee.endDate ? calendarDate(employee.endDate) : lastDay;
      const addEvent = (type: EventType, original: string | null) => {
        if (!original || original > today) return;
        const date = nextOccurrence(original, today);
        if (date > original && date <= lastDay && date <= availableUntil) {
          events.push({ employeeId: employee.id, name: employee.fullName, type, date });
        }
      };

      addEvent("birthday", readBirthDate(employee.profileData));
      addEvent("work_anniversary", started);
    }

    events.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, "vi") ||
      a.employeeId.localeCompare(b.employeeId) || a.type.localeCompare(b.type));
    return { today, events };
  }
}
