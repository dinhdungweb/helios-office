import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { LeaveCalendarQueryDto } from "./leave-calendar.dto";
import { LeaveCalendarService } from "./leave-calendar.service";

// LV-25. Separate from LeaveRequestsController, whose routes need HR permissions: everyone may see
// their own department's calendar; the service checks which departments the viewer may open.
@ApiTags("requests")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("leave-requests/calendar")
export class LeaveCalendarController {
  constructor(private readonly calendar: LeaveCalendarService) {}

  @Get()
  @ApiOkResponse({ description: "Leave, business trips and time out (approved or pending) of a department over a month." })
  get(@CurrentUser() user: AuthenticatedUser, @Query() query: LeaveCalendarQueryDto) {
    return this.calendar.calendar(user, query);
  }
}
