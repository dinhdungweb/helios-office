import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { CreatePayrollTemplateDto, UpdatePayrollTemplateDto } from "./payroll-templates.dto";
import { PayrollTemplatesService } from "./payroll-templates.service";

function validateVersion(version: number) {
  if (version < 1 || version > 2147483647) throw new BadRequestException("Số phiên bản không hợp lệ.");
  return version;
}

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-templates")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollTemplatesController {
  constructor(private readonly templates: PayrollTemplatesService) {}

  @Get()
  list() {
    return this.templates.list();
  }

  @Get("code-policy")
  @SkipAudit()
  codePolicy() {
    return this.templates.codePolicy();
  }

  @Get("options")
  @SkipAudit()
  options(@CurrentUser() user: AuthenticatedUser, @Query("search") search?: string) {
    return this.templates.options(user, typeof search === "string" ? search : "");
  }

  @Get(":id")
  detail(
    @Param("id", ParseUUIDPipe) id: string,
    @Query("version", new ParseIntPipe({ optional: true })) version?: number
  ) {
    return this.templates.detail(id, version === undefined ? undefined : validateVersion(version));
  }

  @Post()
  @SkipAudit()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreatePayrollTemplateDto) {
    return this.templates.create(user, dto);
  }

  @Patch(":id")
  @SkipAudit()
  update(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdatePayrollTemplateDto) {
    return this.templates.update(user, id, dto);
  }

  @Delete(":id")
  @SkipAudit()
  archive(
    @CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string,
    @Query("version", ParseIntPipe) expectedVersion: number
  ) {
    return this.templates.archive(user, id, validateVersion(expectedVersion));
  }
}
