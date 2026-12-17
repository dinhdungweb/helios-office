import { BadRequestException, Body, Controller, ForbiddenException, Get, Put, UseGuards } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { overtimePolicyKey, readOvertimePolicy } from "./overtime-compensation.service";
import { overtimeLimitsKey, overtimePeriods, readOvertimeLimits, type OvertimeLimits } from "./overtime-limits";
import { overtimePunchModes, overtimeRulesKey, readOvertimeRules, type OvertimePunchMode, type OvertimeRules } from "./overtime-rules";

class OvertimeLimitsDto implements OvertimeLimits {
  @IsOptional() @IsInt() @Min(1) @Max(1440) day?: number;
  @IsOptional() @IsInt() @Min(1) @Max(10080) week?: number;
  @IsOptional() @IsInt() @Min(1) @Max(44640) month?: number;
  @IsOptional() @IsInt() @Min(1) @Max(527040) year?: number;
}

class OvertimeRulesDto implements OvertimeRules {
  @IsIn(overtimePunchModes) punchMode!: OvertimePunchMode;
  @IsBoolean() reasonRequired!: boolean;
}

class OvertimePolicyDto {
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsString() @MaxLength(100) leaveTypeId?: string;
  @IsOptional() @IsInt() @Min(1) @Max(1440) minutesPerDay?: number;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => OvertimeLimitsDto) limits?: OvertimeLimitsDto;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => OvertimeRulesDto) rules?: OvertimeRulesDto;
}

@Controller("attendance-requests/overtime-policy")
@UseGuards(JwtAuthGuard)
export class OvertimePolicyController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  async policy(@CurrentUser() user: AuthenticatedUser) {
    const [policy, limits, rules] = await Promise.all([readOvertimePolicy(this.prisma), readOvertimeLimits(this.prisma), readOvertimeRules(this.prisma)]);
    return { policy, limits, rules, canManage: user.account?.adminRole === "system_admin" };
  }

  @Put()
  async save(@CurrentUser() user: AuthenticatedUser, @Body() dto: OvertimePolicyDto) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException("Cần quyền quản trị hệ thống để cấu hình nghỉ bù.");
    if (dto.enabled && (!dto.leaveTypeId || !dto.minutesPerDay)) throw new BadRequestException("Hãy chọn quỹ nghỉ bù và nhập số phút quy đổi.");
    const policy = dto.enabled ? { leaveTypeId: dto.leaveTypeId!, minutesPerDay: dto.minutesPerDay! } : null;
    await this.prisma.$transaction(async (tx) => {
      const previous = await readOvertimePolicy(tx);
      if (policy) {
        const type = await tx.leaveType.findUnique({ where: { id: policy.leaveTypeId } });
        if (!type?.deductsBalance || type.status !== "active") throw new BadRequestException("Chọn loại nghỉ đang dùng và có theo dõi quỹ phép.");
      }
      await tx.adminSetting.upsert({
        where: { key: overtimePolicyKey },
        create: { key: overtimePolicyKey, tier: "module", module: "attendance", category: "attendance", title: "Quy đổi làm thêm sang nghỉ bù", summary: "Quỹ phép nhận nghỉ bù và số phút cho một ngày", owner: "Quản trị hệ thống", status: "configured", controls: [], payload: policy ?? Prisma.JsonNull },
        update: { payload: policy ?? Prisma.JsonNull }
      });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId ?? undefined, source: "manual",
        action: "request.overtime_policy.update", entityType: "AdminSetting", entityId: overtimePolicyKey,
        beforeValue: previous ?? undefined, afterValue: policy ?? Prisma.JsonNull
      } });
      if (dto.limits) {
        const before = await readOvertimeLimits(tx);
        const limits = Object.fromEntries(overtimePeriods.flatMap((period) => dto.limits?.[period] ? [[period, dto.limits[period]]] : []));
        await tx.adminSetting.upsert({
          where: { key: overtimeLimitsKey },
          create: { key: overtimeLimitsKey, tier: "module", module: "attendance", category: "attendance", title: "Hạn mức làm thêm", summary: "Số phút làm thêm tối đa theo kỳ", owner: "Quản trị hệ thống", status: "configured", controls: [], payload: limits },
          update: { payload: limits }
        });
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorId: user.account?.employeeId ?? undefined, source: "manual",
          action: "request.overtime_limits.update", entityType: "AdminSetting", entityId: overtimeLimitsKey, beforeValue: before, afterValue: limits
        } });
      }
      if (dto.rules) {
        const before = await readOvertimeRules(tx);
        const rules: OvertimeRules = { punchMode: dto.rules.punchMode, reasonRequired: dto.rules.reasonRequired };
        await tx.adminSetting.upsert({
          where: { key: overtimeRulesKey },
          create: { key: overtimeRulesKey, tier: "module", module: "attendance", category: "attendance", title: "Quy tắc đơn làm thêm", summary: "Yêu cầu chốt và bắt buộc chọn lý do", owner: "Quản trị hệ thống", status: "configured", controls: [], payload: rules },
          update: { payload: rules }
        });
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorId: user.account?.employeeId ?? undefined, source: "manual",
          action: "request.overtime_rules.update", entityType: "AdminSetting", entityId: overtimeRulesKey, beforeValue: before, afterValue: rules
        } });
      }
    });
    return { policy, limits: await readOvertimeLimits(this.prisma), rules: await readOvertimeRules(this.prisma), canManage: true };
  }
}
