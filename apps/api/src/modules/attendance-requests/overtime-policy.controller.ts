import { BadRequestException, Body, Controller, ForbiddenException, Get, Put, Query, UseGuards } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsBoolean, IsDefined, IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { employmentReasonHistoryWhere, REASON_HISTORY_ACTIONS, type ReasonHistoryQuery } from "../employees/employment-reason-history";
import { overtimePolicyKey, readOvertimePolicy } from "./overtime-compensation.service";
import { overtimeLimitColumns, overtimeLimitsKey, readOvertimeLimits, type OvertimeLimitRow, type OvertimeLimits } from "./overtime-limits";
import { overtimePunchModes, overtimeRulesKey, readOvertimeRules, type OvertimePunchMode, type OvertimeRules } from "./overtime-rules";
import { autoRejectDays, extensionPunchModes, normalizeLeaveRules, onBehalfModes, readRequestRules, requestRulesKey, ruledRequests, ruledRequestTypes, type AutoRejectRule, type LeaveRequestRules, type OnBehalfMode, type RequestRule, type RequestRules, type RuledRequestType } from "./request-rules";

class OvertimeLimitRowDto implements OvertimeLimitRow {
  @IsOptional() @IsString() @MaxLength(100) departmentId!: string | null;
  @IsOptional() @IsInt() @Min(1) @Max(527040) year?: number;
  @IsOptional() @IsInt() @Min(1) @Max(44640) month?: number;
  @IsOptional() @IsInt() @Min(1) @Max(10080) week?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1440) weekday?: number;
  @IsOptional() @IsInt() @Min(1) @Max(1440) dayOff?: number;
}

class OvertimeLimitsDto implements OvertimeLimits {
  @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => OvertimeLimitRowDto) rows!: OvertimeLimitRowDto[];
  @IsBoolean() countExtensions!: boolean;
}

class OvertimeRulesDto implements OvertimeRules {
  @IsIn(overtimePunchModes) punchMode!: OvertimePunchMode;
  @IsBoolean() reasonRequired!: boolean;
}

class RequestRuleDto implements RequestRule {
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(3650) minDays!: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(3650) maxDays!: number | null;
  @IsBoolean() descriptionRequired!: boolean;
  @IsBoolean() blockLongLeave!: boolean;
}

class RequestTypeRulesDto implements Record<RuledRequestType, RequestRule> {
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) leave!: RequestRuleDto;
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) absence!: RequestRuleDto;
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) overtime!: RequestRuleDto;
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) checkin_out!: RequestRuleDto;
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) shift_change!: RequestRuleDto;
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) shift_extension!: RequestRuleDto;
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) shift_registration!: RequestRuleDto;
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) business_trip!: RequestRuleDto;
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) work_regime!: RequestRuleDto;
  @IsDefined() @ValidateNested() @Type(() => RequestRuleDto) resignation!: RequestRuleDto;
}

class LeaveRequestRulesDto implements LeaveRequestRules {
  @IsBoolean() hourly!: boolean;
  @IsBoolean() blockUnassigned!: boolean;
  @IsBoolean() blockDayOff!: boolean;
  @IsBoolean() actualDays!: boolean;
  @IsBoolean() splitDays!: boolean;
}

class AutoRejectOverrideDto {
  @IsArray() @ArrayMinSize(1) @ArrayUnique() @IsIn(ruledRequestTypes, { each: true }) types!: RuledRequestType[];
  @IsOptional() @IsIn(autoRejectDays) days!: number | null;
}

class AutoRejectRuleDto implements AutoRejectRule {
  @IsOptional() @IsIn(autoRejectDays) days!: number | null;
  @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => AutoRejectOverrideDto) overrides!: AutoRejectOverrideDto[];
}

class RequestRulesDto implements RequestRules {
  @IsDefined() @IsObject() @ValidateNested() @Type(() => RequestTypeRulesDto) types!: RequestTypeRulesDto;
  @IsBoolean() blockLateEdit!: boolean;
  @IsIn(extensionPunchModes) extensionPunchMode!: RequestRules["extensionPunchMode"];
  @IsDefined() @IsObject() @ValidateNested() @Type(() => LeaveRequestRulesDto) leave!: LeaveRequestRulesDto;
  @IsBoolean() absenceActualPunches!: boolean;
  @IsBoolean() checkinNaturalMonth!: boolean;
  @IsDefined() @IsObject() @ValidateNested() @Type(() => AutoRejectRuleDto) autoReject!: AutoRejectRuleDto;
  @IsOptional() @IsIn(onBehalfModes) onBehalf!: OnBehalfMode | null;
}

class RequestSettingsDto {
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsString() @MaxLength(100) leaveTypeId?: string;
  @IsOptional() @IsInt() @Min(1) @Max(1440) minutesPerDay?: number;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => OvertimeLimitsDto) limits?: OvertimeLimitsDto;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => OvertimeRulesDto) rules?: OvertimeRulesDto;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => RequestRulesDto) general?: RequestRulesDto;
}

class RequestSettingsHistoryDto {
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @IsIn(REASON_HISTORY_ACTIONS) action?: ReasonHistoryQuery["action"];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
}

type Db = Pick<Prisma.TransactionClient, "adminSetting">;
type Settings = Awaited<ReturnType<typeof settingsOf>>;
async function settingsOf(db: Db) {
  return {
    policy: await readOvertimePolicy(db), limits: await readOvertimeLimits(db),
    rules: await readOvertimeRules(db), general: await readRequestRules(db)
  };
}

const updateAction = "request.general_settings.update";
// Before LV-38 each part was logged on its own.
const earlierActions: Record<string, string> = {
  "request.overtime_policy.update": "Cho phép chọn nghỉ bù",
  "request.overtime_limits.update": "Số giờ tối đa nhân viên được phép làm thêm",
  "request.overtime_rules.update": "Đơn làm thêm yêu cầu chốt"
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const leaveLabels: Record<keyof LeaveRequestRules, string> = {
  hourly: "Cho phép xin nghỉ theo giờ",
  blockUnassigned: "Không cho phép tạo đơn xin nghỉ vào ngày chưa phân ca",
  blockDayOff: "Không cho phép tạo đơn xin nghỉ vào ngày nghỉ tuần hoặc nghỉ lễ",
  actualDays: "Công đơn xin nghỉ tính theo ngày thực tế, không theo phân ca",
  splitDays: "Tách đơn nghỉ phép, nghỉ bù khi tạo nhiều ngày"
};

// Named as on the settings page, for "Lịch sử hoạt động".
export function changedSettings(before: Settings, after: Settings) {
  const changed: string[] = [];
  const check = (label: string, a: unknown, b: unknown) => { if (!same(a, b)) changed.push(label); };
  for (const type of ruledRequestTypes) {
    const { noun, time } = ruledRequests[type];
    const word = type === "checkin_out" ? "check inout" : noun;
    const [a, b] = [before.general.types[type], after.general.types[type]];
    check(`Sử dụng đơn ${word}`, a.enabled, b.enabled);
    check(`Số ngày tối thiểu tính đến thời điểm ${time}, nhân viên có thể làm đơn`, a.minDays, b.minDays);
    check(`Số ngày tối đa tính từ thời điểm ${time}, nhân viên được phép làm đơn`, a.maxDays, b.maxDays);
    check(`Mô tả đơn ${type === "work_regime" ? "chế độ" : word} khi tạo đơn`, a.descriptionRequired, b.descriptionRequired);
    check(`Không cho phép tạo đơn ${noun} khi nhân sự đang nghỉ dài hạn`, a.blockLongLeave, b.blockLongLeave);
  }
  check("Bắt buộc chọn lý do khi tạo đơn làm thêm", before.rules.reasonRequired, after.rules.reasonRequired);
  check("Đơn làm thêm yêu cầu chốt", before.rules.punchMode, after.rules.punchMode);
  check("Số giờ tối đa nhân viên được phép làm thêm", before.limits.rows, after.limits.rows);
  check("Cho phép cộng dồn giờ tăng ca vào giới hạn làm thêm", before.limits.countExtensions, after.limits.countExtensions);
  check("Cho phép chọn nghỉ bù", before.policy && [before.policy.leaveTypeId, before.policy.minutesPerDay], after.policy && [after.policy.leaveTypeId, after.policy.minutesPerDay]);
  check("Đơn tăng ca yêu cầu chốt", before.general.extensionPunchMode, after.general.extensionPunchMode);
  for (const key of Object.keys(leaveLabels) as (keyof LeaveRequestRules)[]) check(leaveLabels[key], before.general.leave[key], after.general.leave[key]);
  check("Tính đi muộn, về sớm theo giờ chấm công thật với đơn vắng mặt yêu cầu chốt", before.general.absenceActualPunches, after.general.absenceActualPunches);
  check("Cho phép giới hạn số lần tạo đơn check in/out theo chu kỳ tháng tự nhiên", before.general.checkinNaturalMonth, after.general.checkinNaturalMonth);
  check("Thời gian để hệ thống sẽ tự động chuyển các đơn từ đang ở trạng thái chờ duyệt sang không duyệt sau khi chốt đơn từ", before.general.autoReject.days, after.general.autoReject.days);
  check("Tùy chỉnh tự động chuyển các đơn từ đang ở trạng thái chờ duyệt sang không duyệt sau khi chốt đơn từ", before.general.autoReject.overrides, after.general.autoReject.overrides);
  check("Người được phép tạo hộ đơn từ", before.general.onBehalf, after.general.onBehalf);
  check("Không cho phép người dùng sửa đơn khi đã quá thời gian tạo đơn", before.general.blockLateEdit, after.general.blockLateEdit);
  return changed;
}

const saved = {
  policy: { key: overtimePolicyKey, title: "Quy đổi làm thêm sang nghỉ bù", summary: "Quỹ phép nhận nghỉ bù và số phút cho một ngày" },
  limits: { key: overtimeLimitsKey, title: "Hạn mức làm thêm", summary: "Số phút làm thêm tối đa theo phòng ban và kỳ" },
  rules: { key: overtimeRulesKey, title: "Quy tắc đơn làm thêm", summary: "Yêu cầu chốt và bắt buộc chọn lý do" },
  general: { key: requestRulesKey, title: "Cài đặt chung đơn từ", summary: "Bật tắt, thời hạn và điều kiện tạo từng loại đơn" }
};

// LV-18, LV-34, LV-38: Đơn từ → Cài đặt chung.
@Controller("attendance-requests/overtime-policy")
@UseGuards(JwtAuthGuard)
export class OvertimePolicyController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  async policy(@CurrentUser() user: AuthenticatedUser) {
    return { ...await settingsOf(this.prisma), canManage: user.account?.adminRole === "system_admin" };
  }

  @Get("history")
  async history(@CurrentUser() user: AuthenticatedUser, @Query() query: RequestSettingsHistoryDto) {
    this.assertAdmin(user);
    const { createdAt } = employmentReasonHistoryWhere(requestRulesKey, query);
    const page = query.page ?? 1;
    const rows = await this.prisma.auditLog.findMany({
      where: {
        entityType: "AdminSetting", createdAt, entityId: { in: Object.values(saved).map(({ key }) => key) },
        action: { in: !query.action || query.action === "update" ? [updateAction, ...Object.keys(earlierActions)] : [] }
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * 50, take: 51,
      select: { id: true, action: true, createdAt: true, afterValue: true, actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } }
    });
    return {
      entries: rows.slice(0, 50).map((row) => ({
        id: row.id, action: "update", createdAt: row.createdAt, actor: row.actorAccount?.displayName ?? row.employee?.fullName ?? null,
        changedFields: earlierActions[row.action] ? [earlierActions[row.action]] : (row.afterValue as { changedFields?: string[] } | null)?.changedFields ?? []
      })),
      nextPage: rows.length > 50 ? page + 1 : null
    };
  }

  @Put()
  async save(@CurrentUser() user: AuthenticatedUser, @Body() dto: RequestSettingsDto) {
    this.assertAdmin(user);
    if (dto.enabled && (!dto.leaveTypeId || !dto.minutesPerDay)) throw new BadRequestException("Hãy chọn quỹ nghỉ bù và nhập số phút quy đổi.");
    const policy = dto.enabled ? { leaveTypeId: dto.leaveTypeId!, minutesPerDay: dto.minutesPerDay! } : null;
    const settings = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${requestRulesKey}, 0))`;
      const before = await settingsOf(tx);
      const stored=(await tx.adminSetting.findUnique({where:{key:overtimePolicyKey}}))?.payload as Prisma.JsonObject|null;
      const keepPlan=stored?.plan?{plan:stored.plan}:{};
      if (policy) {
        const type = await tx.leaveType.findUnique({ where: { id: policy.leaveTypeId } });
        if (!type?.deductsBalance || type.status !== "active") throw new BadRequestException("Chọn loại nghỉ đang dùng và có theo dõi quỹ phép.");
      }
      const limits = dto.limits && { countExtensions: dto.limits.countExtensions, rows: await this.limitRows(tx, dto.limits.rows) };
      const rules = dto.rules && { punchMode: dto.rules.punchMode, reasonRequired: dto.rules.reasonRequired };
      const ruled = dto.general?.autoReject.overrides.flatMap(({ types }) => types) ?? [];
      if (new Set(ruled).size !== ruled.length) throw new BadRequestException("Mỗi loại đơn từ chỉ nằm ở một dòng tùy chỉnh.");
      const general = dto.general && {
        leave: normalizeLeaveRules(dto.general.leave), absenceActualPunches: dto.general.absenceActualPunches, checkinNaturalMonth: dto.general.checkinNaturalMonth,
        autoReject: { days: dto.general.autoReject.days ?? null, overrides: dto.general.autoReject.overrides.map(({ types, days }) => ({ types, days: days ?? null })) },
        onBehalf: dto.general.onBehalf ?? null,
        blockLateEdit: dto.general.blockLateEdit, extensionPunchMode: dto.general.extensionPunchMode,
        types: Object.fromEntries(ruledRequestTypes.map((type) => {
          const { enabled, minDays, maxDays, descriptionRequired, blockLongLeave } = dto.general!.types[type];
          return [type, { enabled, minDays: minDays ?? null, maxDays: maxDays ?? null, descriptionRequired, blockLongLeave }];
        }))
      };
      for (const [part, payload] of Object.entries({ policy: policy ? {...policy,...keepPlan} : stored?.plan?{...stored,enabled:false}:Prisma.JsonNull, limits, rules, general }) as [keyof typeof saved, Prisma.InputJsonValue | undefined][]) {
        if (payload === undefined) continue;
        const { key, title, summary } = saved[part];
        await tx.adminSetting.upsert({
          where: { key },
          create: { key, tier: "module", module: "attendance", category: "attendance", title, summary, owner: "Quản trị hệ thống", status: "configured", controls: [], payload },
          update: { payload }
        });
      }
      const after = await settingsOf(tx);
      const changedFields = changedSettings(before, after);
      if (changedFields.length) {
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorId: user.account?.employeeId ?? undefined, actorAccountId: user.account?.id, source: "manual",
          action: updateAction, entityType: "AdminSetting", entityId: requestRulesKey,
          beforeValue: before as unknown as Prisma.InputJsonValue, afterValue: { ...after, changedFields } as unknown as Prisma.InputJsonValue
        } });
      }
      return after;
    });
    return { ...settings, canManage: true };
  }

  private assertAdmin(user: AuthenticatedUser) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException("Cần quyền quản trị hệ thống để cấu hình đơn từ.");
  }

  private async limitRows(tx: Prisma.TransactionClient, input: OvertimeLimitRowDto[]): Promise<OvertimeLimitRow[]> {
    const rows = input.map((row) => ({
      departmentId: row.departmentId || null,
      ...Object.fromEntries(overtimeLimitColumns.flatMap((column) => row[column] ? [[column, row[column]]] : []))
    })).filter((row) => Object.keys(row).length > 1);
    const ids = rows.map(({ departmentId }) => departmentId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException("Mỗi phòng ban chỉ có một dòng giới hạn làm thêm.");
    const departments = ids.filter((id) => id !== null);
    if (await tx.department.count({ where: { id: { in: departments } } }) !== departments.length) throw new BadRequestException("Phòng ban áp dụng giới hạn làm thêm không tồn tại.");
    return rows;
  }
}
