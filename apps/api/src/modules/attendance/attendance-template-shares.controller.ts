import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Matches } from "class-validator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { ATTENDANCE_READ_PERMISSIONS } from "./automatic-attendance.permissions";
import { AttendanceTemplateSharesService } from "./attendance-template-shares.service";

class SharedMonthDto {
  @Matches(/^20\d{2}-(0[1-9]|1[0-2])$/) month!: string;
}

@ApiTags("attendance")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...ATTENDANCE_READ_PERMISSIONS)
@Controller("attendance-template-shares")
export class AttendanceTemplateSharesController {
  constructor(private readonly shares: AttendanceTemplateSharesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: SharedMonthDto) {
    return this.shares.list(user, query.month);
  }
}
