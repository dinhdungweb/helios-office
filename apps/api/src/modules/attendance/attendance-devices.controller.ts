import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { CreateAttendanceDeviceDto, UpdateAttendanceDeviceDto, ReprocessAttendanceDeviceDto } from "./attendance-devices.dto";
import { AttendanceDevicesService, DEVICE_MANAGE_PERMISSION } from "./attendance-devices.service";

import {PrismaService} from "../../common/prisma/prisma.service";
import {ObjectStorageService} from "../../common/files/object-storage.service";
import { RemoveMachineImportsDto } from "./attendance-devices.dto";
import {deviceImports, hideDeviceImports} from "./device-import-history";

@ApiTags("attendance")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(DEVICE_MANAGE_PERMISSION)
@ApiBearerAuth()
@Controller("attendance-devices")
export class AttendanceDevicesController {
  constructor(private readonly devices: AttendanceDevicesService,private readonly db:PrismaService,private readonly storage:ObjectStorageService) {}

  @Post("import-history/remove")
  removeHistory(@CurrentUser() user: AuthenticatedUser, @Body() body: RemoveMachineImportsDto) {
    return hideDeviceImports(this.db, user, body.ids);
  }

  @Get("import-history")
  importHistory(@CurrentUser() user: AuthenticatedUser,@Query("job") job?:string,@Query("errors") errors?:string) {
    return deviceImports(this.db,this.storage,user,job,errors==="1");
  }

  @Get()
  @ApiOkResponse({ description: "Attendance machines (AT-19) with their last sync, log and error counts." })
  findAll(@CurrentUser() user:AuthenticatedUser,@Query("filter") filter?: string) {
    return this.devices.findAll(filter,user);
  }

  @Get("export-history")
  exportHistory(@CurrentUser() user:AuthenticatedUser) { return this.devices.exportHistory(user); }

  @Get("filter-options")
  filterOptions(@CurrentUser() user: AuthenticatedUser) { return this.devices.filterOptions(user); }

  @Get(":id")
  findOne(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) { return this.devices.findOne(id, user); }

  @Post(":id/reprocess")
  reprocess(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: ReprocessAttendanceDeviceDto) { return this.devices.reprocess(user, id, body.from, body.to); }

  @Post()
  @ApiOkResponse({ description: "Register a machine ahead of its first sync." })
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: CreateAttendanceDeviceDto) {
    return this.devices.create(body, user.account?.employeeId ?? undefined, user.account ? { id: user.account.id, name: user.account.displayName || user.name || "" } : undefined);
  }

  @Patch(":id")
  @ApiOkResponse({ description: "Rename, move or turn a machine on/off; an inactive machine's syncs are refused." })
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: UpdateAttendanceDeviceDto) {
    if (body.deviceId === null) throw new BadRequestException("Nhập mã máy.");
    return this.devices.update(id, body, user.account?.employeeId ?? undefined, user);
  }

  @Delete(":id")
  @ApiOkResponse({ description: "Delete a machine that never sent a log." })
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.devices.remove(id, user.account?.employeeId ?? undefined);
  }
}
