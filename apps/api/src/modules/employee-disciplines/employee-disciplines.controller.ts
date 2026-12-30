import { Body, Controller, Get, Header, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { CreateEmployeeDisciplineDto, CreateInternalDisciplinesDto } from "./employee-disciplines.dto";
import { EmployeeDisciplinesService } from "./employee-disciplines.service";

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller("employees/:id/disciplines")
export class EmployeeDisciplinesController {
  constructor(private readonly disciplines: EmployeeDisciplinesService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.disciplines.list(user, id);
  }

  @Post("internal")
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS)
  internal(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: CreateInternalDisciplinesDto) {
    return this.disciplines.createInternal(user, id, dto);
  }

  @Post()
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS)
  create(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: CreateEmployeeDisciplineDto) {
    return this.disciplines.create(user, id, dto);
  }
}
