import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { CreateSalaryGradeDto, UpdateSalaryGradeDto } from "./salary-grades.dto";
import { SalaryGradesService } from "./salary-grades.service";

@ApiTags("salary")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller("salary-grades")
export class SalaryGradesController {
  constructor(private readonly grades: SalaryGradesService) {}

  @Get()
  @RequirePermissions("permission.salary.manage")
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.grades.list(user);
  }

  @Post()
  @RequirePermissions("permission.salary.manage")
  create(@Body() dto: CreateSalaryGradeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grades.create(user, dto);
  }

  @Patch(":id")
  @RequirePermissions("permission.salary.manage")
  update(@Param("id") id: string, @Body() dto: UpdateSalaryGradeDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grades.update(user, id, dto);
  }
}
