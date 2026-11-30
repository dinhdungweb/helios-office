import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission } from "../auth/permissions.decorator";
import { ContractTypeDto, UpdateContractTypeDto } from "./contracts.dto";
import { ContractsService } from "./contracts.service";

// CT-08: contract types. Read by whoever writes contracts or profiles; changed by contract managers.
@ApiTags("contracts")
@UseGuards(JwtAuthGuard, PermissionGuard)
@ApiBearerAuth()
@Controller("contract-types")
export class ContractTypesController {
  constructor(private readonly contracts: ContractsService) {}

  @Get()
  @RequireAnyPermission("permission.hrm-contracts.view", "permission.hrm-contracts.manage", "employees.department.manage", "system.accounts.manage")
  @ApiOkResponse({ description: "Contract types." })
  list(@Query("includeArchived") includeArchived?: string) {
    return this.contracts.listTypes(includeArchived === "true");
  }

  @Post()
  @RequireAnyPermission("permission.hrm-contracts.manage", "employees.department.manage")
  @ApiOkResponse({ description: "Create a contract type." })
  create(@CurrentUser() user: AuthenticatedUser, @Body() body: ContractTypeDto) {
    return this.contracts.createType(user, body);
  }

  @Patch(":id")
  @RequireAnyPermission("permission.hrm-contracts.manage", "employees.department.manage")
  @ApiOkResponse({ description: "Edit or archive a contract type." })
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() body: UpdateContractTypeDto) {
    return this.contracts.updateType(user, id, body);
  }

  @Delete(":id")
  @RequireAnyPermission("permission.hrm-contracts.manage", "employees.department.manage")
  @ApiOkResponse({ description: "Delete a contract type no contract uses." })
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.contracts.deleteType(user, id);
  }
}
