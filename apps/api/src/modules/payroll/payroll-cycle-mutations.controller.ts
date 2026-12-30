import { PayrollCycleIdPipe } from "./payroll-cycle-id.pipe";
import { Body, Controller, Delete, Get, Header, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { PayrollCycleMutationsService } from "./payroll-cycle-mutations.service";
import { PayrollCalculationRunsService } from "./payroll-calculation-runs.service";
import { PayrollCycleApprovalService } from "./payroll-cycle-approval.service";
import { PayrollCycleConfigurationDto } from "./payroll-cycle-configuration";

import { AddPayrollMembersDto, LockPayrollCycleDto, PayrollMemberOptionsDto, RemovePayrollMembersDto, RenameCycleDto, UpdatePayrollItemDto } from "./payroll-cycle-mutations.dto";

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-cycles")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollCycleMutationsController {
  constructor(private readonly mutations: PayrollCycleMutationsService, private readonly approval: PayrollCycleApprovalService,
    private readonly runs: PayrollCalculationRunsService) {}

  @Get(":id/approval")
  @RequireAnyPermission("permission.payroll.manage", "permission.payroll.view")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  approvalDetails(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    return this.approval.details(user, id);
  }

  @Post(":id/submit")
  @SkipAudit()
  submit(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    return this.approval.submit(user, id);
  }

  @Post(":id/publish")
  @SkipAudit()
  publish(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    return this.approval.publish(user, id);
  }

  @Post(":id/send-payslips")
  @SkipAudit()
  sendPayslips(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    return this.approval.sendPayslips(user, id);
  }

  @Get(":id/configuration")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  configuration(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    return this.mutations.configuration(user, id);
  }

  @Get(":id/configuration/people")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  configurationPeople(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @Query() input: PayrollMemberOptionsDto) {
    return this.mutations.configurationPeople(user, id, input.q);
  }

  @Patch(":id/configuration")
  @SkipAudit()
  updateConfiguration(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @Body() dto: PayrollCycleConfigurationDto) {
    return this.mutations.updateConfiguration(user, id, dto);
  }
  @Get(":id/history")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  history(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @Query("before") before?: string) {
    return this.mutations.history(user, id, false, before);
  }

  @Get(":id/member-history")
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  memberHistory(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string, @Query("before") before?: string) {
    return this.mutations.history(user, id, true, before);
  }

  @Patch(":id")
  @SkipAudit()
  rename(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: RenameCycleDto) {
    return this.mutations.rename(user, id, dto.name);
  }

  @Delete(":id")
  @SkipAudit()
  deleteCycle(@CurrentUser() user: AuthenticatedUser, @Param("id", PayrollCycleIdPipe) id: string) {
    return this.mutations.deleteCycle(user, id);
  }

  @Post(":id/lock")
  @SkipAudit()
  lock(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() input: LockPayrollCycleDto) {
    return this.mutations.changeLock(user, id, "locked", input?.reason);
  }

  @Post(":id/unlock")
  @SkipAudit()
  unlock(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.mutations.changeLock(user, id, "draft");
  }

  @Get(":id/member-options")
  @Header("Cache-Control", "private, no-store")
  memberOptions(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Query() input: PayrollMemberOptionsDto) {
    return this.mutations.memberOptions(user, id, input.q);
  }

  @Post(":id/members")
  @SkipAudit()
  async addMembers(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() input: AddPayrollMembersDto) {
    const result = await this.mutations.addMembers(user, id, input);
    await this.runs.calculateNew(user, id);
    return result;
  }

  @Post(":id/members/remove")
  @SkipAudit()
  removeMembers(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() input: RemovePayrollMembersDto) {
    return this.mutations.removeMembers(user, id, input.employeeIds);
  }

  @Post(":id/members/:employeeId/result")
  @SkipAudit()
  createMemberResult(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Param("employeeId") employeeId: string, @Body() input: UpdatePayrollItemDto) {
    return this.mutations.createMemberResult(user, id, employeeId, input.net);
  }
}
