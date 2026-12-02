import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CreateSalaryProfileDto } from "./salary-profiles.dto";
import { SalaryProfilesService } from "./salary-profiles.service";

// PY-07: an employee's salary history. Access is checked per employee in the service (self, or
// permission.salary.* over the employee's department).
@ApiTags("salary")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("employees/:id/salary-profiles")
export class SalaryProfilesController {
  constructor(private readonly salary: SalaryProfilesService) {}

  @Get()
  @ApiOkResponse({ description: "Salary history of an employee, newest first, with the row in force today." })
  list(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.salary.list(user, id);
  }

  @Post()
  @ApiOkResponse({ description: "Add a salary from a date; the row before is closed the day before." })
  create(@Param("id") id: string, @Body() body: CreateSalaryProfileDto, @CurrentUser() user: AuthenticatedUser) {
    return this.salary.create(user, id, body);
  }
}
