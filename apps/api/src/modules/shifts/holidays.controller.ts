import { HolidayBatchDto } from "./holiday-batch.dto";
import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { AddFixedHolidaysDto, CreateHolidayDto, HolidayYearQueryDto, UpdateHolidayDto } from "./holidays.dto";
import { HolidaysService } from "./holidays.service";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";

@ApiTags("attendance")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireAnyPermission(...ATTENDANCE_READ_PERMISSIONS)
@ApiBearerAuth()
@Controller("holidays")
export class HolidaysController {
  constructor(private readonly holidays: HolidaysService) {}

  @Get("list")
  async list(@CurrentUser() user: AuthenticatedUser) {
    const manage =
      user.account?.adminRole === "system_admin" ||
      !!user.account?.effectivePermissionKeys.includes(ATTENDANCE_SETUP_PERMISSION);
    return this.holidays.listWithCreators(user, manage);
  }

  @Post("batch")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  async createBatch(@Body() body: HolidayBatchDto, @CurrentUser() user: AuthenticatedUser) {
    await this.holidays.assertCanCreate(user);
    return this.holidays.createBatch(body, user.account?.employeeId ?? undefined);
  }

  @Put("group/:id")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  async replaceGroup(@Param("id") id: string, @Body() body: HolidayBatchDto, @CurrentUser() user: AuthenticatedUser) {
    await this.holidays.assertCanCreate(user);
    return this.holidays.createBatch(body, user.account?.employeeId ?? undefined, id);
  }

  @Delete("group/:id")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  removeGroup(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.holidays.createBatch({ rows: [] }, user.account?.employeeId ?? undefined, id);
  }

  @Get()
  @ApiOkResponse({ description: "Holidays, make-up working days and company days off of a year (AT-10)." })
  findByYear(@Query() query: HolidayYearQueryDto) {
    return this.holidays.findByYear(query.year);
  }

  @Post()
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  @ApiOkResponse({ description: "Add a holiday, make-up working day or company day off." })
  async create(@Body() body: CreateHolidayDto, @CurrentUser() user: AuthenticatedUser) {
    await this.holidays.assertCanCreate(user);
    return this.holidays.create(body, user.account?.employeeId ?? undefined);
  }

  @Post("fixed")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  @ApiOkResponse({ description: "Add the fixed solar public holidays of a year; existing dates are kept." })
  async addFixed(@Body() body: AddFixedHolidaysDto, @CurrentUser() user: AuthenticatedUser) {
    await this.holidays.assertCanCreate(user);
    return this.holidays.addFixedHolidays(body.year, user.account?.employeeId ?? undefined);
  }

  @Patch(":id")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  @ApiOkResponse({ description: "Update a holiday." })
  update(@Param("id") id: string, @Body() body: UpdateHolidayDto, @CurrentUser() user: AuthenticatedUser) {
    return this.holidays.update(id, body, user.account?.employeeId ?? undefined);
  }

  @Delete(":id")
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  @ApiOkResponse({ description: "Delete a holiday." })
  remove(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.holidays.remove(id, user.account?.employeeId ?? undefined);
  }
}
