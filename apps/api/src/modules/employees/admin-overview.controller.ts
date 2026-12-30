import { Controller, Get, Header, NotFoundException, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ATTENDANCE_READ_PERMISSIONS } from "../attendance/automatic-attendance.permissions";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { EmployeeRecordsService } from "../employee-records/employee-records.service";
import { EMPLOYEE_MANAGE_KEYS } from "./employee-permissions";
import { ProfileAttendanceQuery, ProfileAttendanceService } from "./profile-attendance.service";
import { PersonalOverviewService } from "./personal-overview.service";

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller("employees")
export class AdminOverviewController {
  constructor(
    private readonly records: EmployeeRecordsService,
    private readonly scopes: DataScopeService,
    private readonly overview: PersonalOverviewService,
    private readonly attendance: ProfileAttendanceService,
  ) {}

  @Get(":id/profile-overview")
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS)
  @Header("Cache-Control", "private, no-store")
  async summary(@CurrentUser() user: AuthenticatedUser, @Param("id") employeeId: string) {
    return this.overview.read(user, employeeId, await this.profileAccess(user, employeeId));
  }

  @Get(":id/attendance-indicators")
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS)
  @Header("Cache-Control", "private, no-store")
  async indicators(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") employeeId: string,
    @Query() query: ProfileAttendanceQuery,
  ) {
    const access = await this.profileAccess(user, employeeId);
    if (!access.attendance) throw new NotFoundException("Không tìm thấy dữ liệu chấm công của nhân sự.");
    return this.attendance.read(user, query, employeeId);
  }

  private async profileAccess(user: AuthenticatedUser, employeeId: string) {
    const access = await this.records.access(user, employeeId);
    if (!access.canManage) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    const account = user.account;
    let attendance = account?.adminRole === "system_admin";
    if (!attendance && ATTENDANCE_READ_PERMISSIONS.some((k) => account?.effectivePermissionKeys.includes(k))) {
      const scope = await this.scopes.resolve(user, ATTENDANCE_READ_PERMISSIONS);
      try {
        await this.scopes.assertEmployeeInScope(scope, employeeId);
        attendance = true;
      } catch (e) {
        if (!(e instanceof NotFoundException)) throw e;
      }
    }
    return { attendance, sensitive: access.canViewSensitive };
  }
}
