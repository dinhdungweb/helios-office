import { Body, Controller, Get, Header, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { AssignEmployeeWelfareDto } from "./employee-welfare.dto";
import { EmployeeWelfareService } from "./employee-welfare.service";

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller("employees/:id/welfare")
export class EmployeeWelfareController {
  constructor(private readonly welfare: EmployeeWelfareService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.welfare.list(user, id);
  }

  @Post()
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS)
  create(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: AssignEmployeeWelfareDto) {
    return this.welfare.assign(user, id, dto);
  }
}
