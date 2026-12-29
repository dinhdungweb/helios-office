import { BadRequestException, Body, Controller, Delete, Get, Header, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, StreamableFile, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { XLSX_MIME_TYPE } from "../../common/import-export/spreadsheet";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { CreatePayrollTemplateDto, ExportPayrollTemplatesDto, PayrollTemplateIdsDto, PayrollTemplateStatusDto, UpdatePayrollTemplateDto } from "./payroll-templates.dto";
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
  codePolicy(@CurrentUser() user: AuthenticatedUser) {
    return this.templates.codePolicy(user);
  }

  @Get("options")
  @SkipAudit()
  options(@CurrentUser() user: AuthenticatedUser, @Query("search") search?: string) {
    return this.templates.options(user, typeof search === "string" ? search : "");
  }

  @Post("export")
  @SkipAudit()
  @Header("Cache-Control", "private, no-store")
  async export(@CurrentUser() user: AuthenticatedUser, @Body() dto: ExportPayrollTemplatesDto) {
    const { body, fileName } = await this.templates.export(user, dto);
    return new StreamableFile(body, { type: XLSX_MIME_TYPE, disposition: `attachment; filename="${fileName}"` });
  }

  @Post("status")
  @SkipAudit()
  setStatus(@CurrentUser() user: AuthenticatedUser, @Body() dto: PayrollTemplateStatusDto) {
    return this.templates.setStatus(user, dto.templateIds, dto.active);
  }

  @Post("delete")
  @SkipAudit()
  remove(@CurrentUser() user: AuthenticatedUser, @Body() dto: PayrollTemplateIdsDto) {
    return this.templates.remove(user, dto.templateIds);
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
