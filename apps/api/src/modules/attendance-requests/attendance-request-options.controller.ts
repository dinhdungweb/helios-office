import { absenceChoices } from "./absence-reasons";
import { overtimeReasonChoices } from "./overtime-reasons";
import { resignationReasonChoices } from "./resignation-reasons";
import { catalogChoices, readCatalog } from "./request-catalogs";
import { readOvertimeRules } from "./overtime-rules";
import { ATTENDANCE_SETUP_PERMISSION } from "../shifts/shifts.controller";
import { overtimeLocations } from "./overtime-locations";
import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../../common/prisma/prisma.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { requestTargetForOptions } from "../requests/request-creation-scope";
import { RequestOptionsQueryDto } from "./attendance-requests.dto";
import { dbDate, resolveDay } from "./request-day";
import { shiftSnapshot } from "./shift-exchange";
import { requiredMinutesFor } from "../shifts/shift-rules";

// What the overtime, check-in/out and shift change forms show for a date (LV-18 → LV-20): the
// signed-in person's shift that day, what the timesheet recorded, and the shifts they may change to.
// Own data only, so signing in is enough.
@ApiTags("requests")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("attendance-requests")
export class AttendanceRequestOptionsController {
  constructor(private readonly prisma: PrismaService, private readonly dataScope: DataScopeService) {}

  @Get("options")
  @ApiOkResponse({ description: "My shift, holiday and recorded punches on the date, plus the active shifts." })
  async options(@CurrentUser() user: AuthenticatedUser, @Query() query: RequestOptionsQueryDto) {
    const employeeId = await requestTargetForOptions(this.prisma, this.dataScope, user, query.employeeId);

    const [day, recorded, shifts] = await Promise.all([
      resolveDay(this.prisma as never, employeeId, query.date),
      this.prisma.attendanceDay.findUnique({
        where: { employeeId_workDate: { employeeId, workDate: dbDate(query.date) } },
        select: { checkIn: true, checkOut: true, status: true, workUnits: true }
      }),
      this.prisma.shift.findMany({
        where: { status: "active" },
        select: { id: true, code: true, name: true, type: true, startMinute: true, endMinute: true,
          breakStartMinute: true, breakEndMinute: true, requiredMinutes: true, segments: true },
        orderBy: [{ startMinute: "asc" }, { code: "asc" }]
      })
    ]);

    const [locations, reasons, absenceReasons, overtimeRules, checkinReasons, tripReasons, transports, fees, resignationReasons] = await Promise.all([
      overtimeLocations(this.prisma, employeeId, day),
      overtimeReasonChoices(this.prisma, employeeId), absenceChoices(this.prisma,employeeId),
      readOvertimeRules(this.prisma),
      catalogChoices(this.prisma, "checkin", employeeId), catalogChoices(this.prisma, "trip", employeeId),
      readCatalog(this.prisma, "transport"), readCatalog(this.prisma, "fee"),
      resignationReasonChoices(this.prisma, employeeId)
    ]);
    return {
      date: query.date,
      employed: day.employed,
      locations, absenceReasons, overtimeRules, resignationReasons,
      checkinReasons: checkinReasons.map(({ id, name, maximum, period, fined }) => ({ id, name, maximum, period, fined })),
      tripReasons: tripReasons.map(({ id, name, maximum, period, requiredPunches }) => ({ id, name, maximum, period, requiredPunches })),
      transports: transports.filter(({ active }) => active).map(({ id, name }) => ({ id, name })),
      fees: fees.filter(({ active }) => active).map(({ id, name, amount }) => ({ id, name, amount: amount ?? null })),
      overtimeReasons: reasons.map(({ id, name, requiredPunches, breaks }) => ({ id, name, requiredPunches, breaks })),
      canCreateOvertimeReason: user.account?.adminRole === "system_admin" || user.account?.effectivePermissionKeys.includes(ATTENDANCE_SETUP_PERMISSION),
      shift: day.shift ? shiftSnapshot(day.shift) : null,
      scheduledShifts: day.shifts?.map(shiftSnapshot) ?? [],
      holiday: day.holiday,
      recorded: recorded ? { checkIn: recorded.checkIn, checkOut: recorded.checkOut, status: recorded.status, workUnits: Number(recorded.workUnits) } : null,
      shifts: shifts.map(shift => ({ ...shiftSnapshot(shift), minutes: requiredMinutesFor(shift),
        breakStartMinute: shift.breakStartMinute, breakEndMinute: shift.breakEndMinute }))
    };
  }
}
