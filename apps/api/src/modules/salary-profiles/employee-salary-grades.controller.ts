import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { GradePositionDto } from "./salary-grades.dto";
import { SalaryGradesService } from "./salary-grades.service";

@ApiTags("salary")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller("employees/:id/salary-grades")
export class EmployeeSalaryGradesController {
  constructor(private readonly grades: SalaryGradesService) {}

  @Get()
  @RequirePermissions("employees.department.manage", "permission.salary.manage")
  choices(@Param("id") id: string, @Query() query: GradePositionDto, @CurrentUser() user: AuthenticatedUser) {
    return this.grades.choices(user, id, query.positionId);
  }
}
