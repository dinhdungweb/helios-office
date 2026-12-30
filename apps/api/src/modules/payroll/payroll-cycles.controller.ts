import { Body, Controller, Get, Header, Param, Post, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { XLSX_MIME_TYPE } from "../../common/import-export/spreadsheet";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { PayrollCalculationRunsService } from "./payroll-calculation-runs.service";
import { CreatePayrollCycleDto, ExportPayrollSummaryDto } from "./payroll-cycle.dto";
import { PayrollCyclesService } from "./payroll-cycles.service";

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-cycles")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequireTwoFactorStepUp("payroll")
export class PayrollCyclesController {
  constructor(private readonly cycles: PayrollCyclesService, private readonly runs: PayrollCalculationRunsService) {}

  @Get("summary")
  @RequireAnyPermission("permission.payroll.view", "permission.payroll.manage")
  @Header("Cache-Control", "private, no-store")
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.cycles.listSummaries(user);
  }

  @Get("scope-options")
  @RequirePermissions("permission.payroll.manage")
  scopeOptions(@CurrentUser() user: AuthenticatedUser) {
    return this.cycles.scopeOptions(user);
  }

  @Post("summary/export")
  @RequirePermissions("permission.payroll.manage")
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  async exportSummary(@CurrentUser() user: AuthenticatedUser, @Body() dto: ExportPayrollSummaryDto) {
    const { body, fileName } = await this.cycles.exportSummaries(user, dto.cycleIds, dto.fields);
    return new StreamableFile(body, { type: XLSX_MIME_TYPE, disposition: `attachment; filename="${fileName}"` });
  }

  @Get(":id/items")
  @RequireAnyPermission("permission.payroll.view", "permission.payroll.manage")
  @Header("Cache-Control", "private, no-store")
  items(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    return this.cycles.readItems(user, id);
  }

  @Get(":id/export")
  @RequirePermissions("permission.payroll.manage")
  @Header("Cache-Control", "private, no-store")
  async exportItems(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string) {
    const { body, fileName } = await this.cycles.exportItems(user, id);
    return new StreamableFile(body, { type: XLSX_MIME_TYPE, disposition: `attachment; filename="${fileName}"` });
  }

  @Post()
  @RequirePermissions("permission.payroll.manage")
  @SkipAudit()
  async create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePayrollCycleDto) {
    const cycle = await this.cycles.create(user, dto);
    await this.runs.calculateNew(user, cycle.id);
    return cycle;
  }
}
