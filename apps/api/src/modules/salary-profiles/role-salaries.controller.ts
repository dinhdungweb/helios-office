import { Body, Controller, Get, Param, ParseEnumPipe, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { ROLE_SALARY_KINDS, type RoleSalaryKind, SaveRoleSalariesDto } from "./role-salaries.dto";
import { RoleSalariesService } from "./role-salaries.service";

const kinds = Object.fromEntries(ROLE_SALARY_KINDS.map((kind) => [kind, kind]));

// AT-54: "Lương lưu động" of an employee. Access is checked per employee in the service.
@ApiTags("salary")
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller("employees/:id/role-salaries/:kind")
export class RoleSalariesController {
  constructor(private readonly roles: RoleSalariesService) {}

  @Get()
  @ApiOkResponse({ description: "Mobile (or concurrent) salaries by department, position and period." })
  list(@Param("id") id: string, @Param("kind", new ParseEnumPipe(kinds)) kind: RoleSalaryKind, @CurrentUser() user: AuthenticatedUser) {
    return this.roles.list(user, id, kind);
  }

  @Put()
  @ApiOkResponse({ description: "Replace the employee's mobile (or concurrent) salaries." })
  save(@Param("id") id: string, @Param("kind", new ParseEnumPipe(kinds)) kind: RoleSalaryKind, @Body() body: SaveRoleSalariesDto, @CurrentUser() user: AuthenticatedUser) {
    return this.roles.save(user, id, kind, body);
  }
}
