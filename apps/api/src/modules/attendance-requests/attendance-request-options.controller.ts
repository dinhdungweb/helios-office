import { absenceChoices } from "./absence-reasons";
import { overtimeReasonChoices } from "./overtime-reasons";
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
    const employeeId = await requestTargetForOptions(this.dataScope, user, query.employeeId);

    const [day, recorded, shifts] = await Promise.all([
      resolveDay(this.prisma as never, employeeId, query.date),
      this.prisma.attendanceDay.findUnique({
        where: { employeeId_workDate: { employeeId, workDate: dbDate(query.date) } },
        select: { checkIn: true, checkOut: true, status: true, workUnits: true }
      }),
      this.prisma.shift.findMany({
        where: { status: "active" },
        select: { id: true, code: true, name: true, startMinute: true, endMinute: true },
        orderBy: [{ startMinute: "asc" }, { code: "asc" }]
      })
    ]);

    const [locations, reasons, absenceReasons, overtimeRules] = await Promise.all([
      overtimeLocations(this.prisma, employeeId, day),
      overtimeReasonChoices(this.prisma, employeeId), absenceChoices(this.prisma,employeeId),
      readOvertimeRules(this.prisma)
    ]);
    return {
      date: query.date,
      employed: day.employed,
      locations, absenceReasons, overtimeRules,
      overtimeReasons: reasons.map(({ id, name, requiredPunches, breaks }) => ({ id, name, requiredPunches, breaks })),
      canCreateOvertimeReason: user.account?.adminRole === "system_admin" || user.account?.effectivePermissionKeys.includes(ATTENDANCE_SETUP_PERMISSION),
      shift: day.shift ? { id: day.shift.id, code: day.shift.code, name: day.shift.name, startMinute: day.shift.startMinute, endMinute: day.shift.endMinute } : null,
      holiday: day.holiday,
      recorded: recorded ? { checkIn: recorded.checkIn, checkOut: recorded.checkOut, status: recorded.status, workUnits: Number(recorded.workUnits) } : null,
      shifts
    };
  }
}
