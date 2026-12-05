import { BadRequestException, Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsInt, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { ATTENDANCE_SETUP_PERMISSION } from "../shifts/shifts.controller";
import { getWorkRegimeReasons, WORK_REGIME_REASONS_KEY } from "./work-regime-reasons";

class WorkRegimeReasonDto {
  @Matches(/^[a-z][a-z0-9_-]{0,39}$/) code!: string;
  @IsString() @MinLength(1) @MaxLength(120) label!: string;
  @IsInt() @Min(0) @Max(720) late!: number;
  @IsInt() @Min(0) @Max(720) early!: number;
  @IsInt() @Min(1) @Max(720) total!: number;
}

class SaveWorkRegimeReasonsDto {
  @IsArray() @ArrayMaxSize(50) @ValidateNested({ each: true }) @Type(() => WorkRegimeReasonDto)
  reasons!: WorkRegimeReasonDto[];
}

@Controller("work-regime-reasons")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class WorkRegimeReasonsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  reasons() {
    return getWorkRegimeReasons(this.prisma);
  }

  @Put()
  @RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
  async save(@CurrentUser() user: AuthenticatedUser, @Body() dto: SaveWorkRegimeReasonsDto) {
    const reasons = dto.reasons.map(({ code, label, late, early, total }) => ({ code, label: label.trim(), late, early, total }));
    if (new Set(reasons.map(({ code }) => code)).size !== reasons.length) throw new BadRequestException("Mã lý do không được trùng.");
    if (reasons.some(({ label, late, early, total }) => !label || late > total || early > total)) {
      throw new BadRequestException("Nhập tên lý do và hạn mức từng phía không vượt quá hạn mức tổng.");
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.adminSetting.upsert({
        where: { key: WORK_REGIME_REASONS_KEY },
        create: { key: WORK_REGIME_REASONS_KEY, tier: "module", module: "attendance", category: "attendance", title: "Lý do làm theo chế độ", summary: "Hạn mức theo lý do", owner: "Nhân sự", status: "configured", controls: [], payload: reasons },
        update: { payload: reasons }
      });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId ?? undefined, source: "manual",
        action: "attendance.work_regime_reasons.update", entityType: "AdminSetting", entityId: WORK_REGIME_REASONS_KEY, afterValue: reasons
      } });
    });
    return reasons;
  }
}
