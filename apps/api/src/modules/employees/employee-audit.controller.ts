import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags, PickType } from "@nestjs/swagger";
import { Max } from "class-validator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ListQueryDto } from "../../common/pagination/list-query";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { EmployeeAuditService } from "./employee-audit.service";
import { EMPLOYEE_MANAGE_KEYS } from "./employee-permissions";

class EmployeeAuditQueryDto extends PickType(ListQueryDto, ["page", "limit"]) {
  @Max(1_000_000)
  declare page?: number;
}

@ApiTags("employees")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, PermissionGuard)
@Controller("employees")
export class EmployeeAuditController {
  constructor(private readonly history: EmployeeAuditService, private readonly scopes: DataScopeService) {}

  @Get(":id/audit")
  @RequirePermissions(...EMPLOYEE_MANAGE_KEYS)
  @ApiOkResponse({ description: "Paginated employee profile change history, with employee management scope and approved display fields." })
  async list(@CurrentUser() user: AuthenticatedUser, @Param("id") employeeId: string, @Query() query: EmployeeAuditQueryDto) {
    const scope = await this.scopes.resolve(user, EMPLOYEE_MANAGE_KEYS);
    return this.history.list(employeeId, scope, query);
  }
}
