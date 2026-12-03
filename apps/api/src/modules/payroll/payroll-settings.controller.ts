import { Body, Controller, ForbiddenException, Get, Header, Patch, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, ValidateIf, ValidateNested } from "class-validator";
import { isDeepStrictEqual } from "node:util";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";
import { lockPayrollSettings, payrollSettingsKey as key, readPayrollSettings, validatePayrollCodePattern, validatePayrollProductCodePattern, writePayrollSettings } from "./payroll-settings";

const updatedAction = "admin_setting.payroll.general.update";

class PayrollCodePolicyDto {
  @IsString() @MaxLength(160) pattern!: string;
  @IsBoolean() allowManual!: boolean;
  @ValidateIf((_dto, value) => value !== undefined) @IsInt() @Min(0) @Max(2_000_000_000) next?: number;
}

class PayrollSettingsDto {
  @ValidateIf((_dto, value) => value !== null)
  @IsInt()
  @Min(0)
  @Max(36500)
  unlockDays!: number | null;

  @IsOptional() @IsInt() @Min(1) @Max(12) payslipMonths?: number | null;
  @ValidateIf((_dto, value) => value !== undefined) @IsBoolean() showPayslipSegments?: boolean;
  @ValidateIf((_dto, value) => value !== undefined) @IsBoolean() allowDraftPayslip?: boolean;
  @ValidateIf((_dto, value) => value !== undefined) @IsBoolean() useApprovalWorkflow?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(36500) payslipFeedbackDays?: number | null;
  @ValidateIf((_dto, value) => value !== undefined) @IsBoolean() includeSecondaryEmployees?: boolean;
  @ValidateIf((_dto, value) => value !== undefined) @IsObject() @ValidateNested() @Type(() => PayrollCodePolicyDto)
  templateCode?: PayrollCodePolicyDto;
  @ValidateIf((_dto, value) => value !== undefined) @IsObject() @ValidateNested() @Type(() => PayrollCodePolicyDto)
  productCode?: PayrollCodePolicyDto;
}

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-settings")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollSettingsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async read(@CurrentUser() user: AuthenticatedUser) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException();
    const [settings, entries] = await Promise.all([
      readPayrollSettings(this.prisma),
      this.prisma.auditLog.findMany({ where: { action: updatedAction, entityType: "AdminSetting", entityId: key },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 25,
        select: { id: true, createdAt: true, beforeValue: true, afterValue: true, actorAccount: { select: { displayName: true } } } })
    ]);
    return { ...settings, entries };
  }

  @Patch()
  @SkipAudit()
  async update(@CurrentUser() user: AuthenticatedUser, @Body() { templateCode, productCode, ...changes }: PayrollSettingsDto) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException();
    if (templateCode) validatePayrollCodePattern(templateCode.pattern);
    if (productCode) validatePayrollProductCodePattern(productCode.pattern);
    return this.prisma.$transaction(async (tx) => {
      await lockPayrollSettings(tx);
      const before = await readPayrollSettings(tx);
      const payload = { ...before, ...Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)),
        templateCode: templateCode ? { ...templateCode, next: templateCode.next ?? before.templateCode.next } : before.templateCode,
        productCode: productCode ? { ...productCode, next: productCode.next ?? before.productCode.next } : before.productCode };
      if (isDeepStrictEqual(before, payload)) return payload;
      await writePayrollSettings(tx, payload);
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorAccountId: user.account?.id, actorId: user.account?.employeeId,
        entityType: "AdminSetting", entityId: key, action: updatedAction, beforeValue: before, afterValue: payload
      } });
      return payload;
    });
  }
}
