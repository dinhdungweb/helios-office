import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { EmployeeStatus, Prisma, type AttendanceDayStatus } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { pageArgs, paginated, sortArgs } from "../../common/pagination/list-query";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { AttendanceListQueryDto, MyAttendanceQueryDto } from "./attendance-query.dto";
import { matchByEmployeeCode, qualifiedAttendanceCode } from "./attendance-code";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import {
  type AttendanceSyncErrorResult,
  AttendanceSyncDto,
  type AttendanceSyncLogDto
} from "./attendance-sync.dto";
import { addDays, localDate, zonedInstant } from "./engine/zoned-time";
import { loadPersonalAttendanceLeave } from "./personal-attendance-leave";
import { loadPersonalDay } from "./personal-attendance-day";
import { loadPersonalRequestTypes } from "./personal-attendance-requests";
import { assertPersonalMonthsViewable, monthsBetween } from "./personal-timesheet-access";

type AcceptedPunch = {
  employeeId: string;
  punchTime: Date;
};

export const ATTENDANCE_VIEW_PERMISSIONS = ["permission.attendance.view", "permission.attendance.manage"];
const DAY_SORT_FIELDS = ["workDate", "lateMinutes", "earlyMinutes", "workedMinutes", "workUnits"] as const;
const MAX_MY_DAYS = 62;

const DAY_INCLUDE = {
  employee: { select: { id: true, code: true, fullName: true, department: { select: { id: true, name: true } } } },
  shift: { select: { id: true, code: true, name: true, color: true, startMinute: true, endMinute: true } }
} satisfies Prisma.AttendanceDayInclude;

const dbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);

// AttendanceDay as the API returns it: calendar dates as YYYY-MM-DD, units as numbers, and the
// rule snapshot left out.
function toDayView(day: Prisma.AttendanceDayGetPayload<{ include: typeof DAY_INCLUDE }>) {
  const { policySnapshot: _snapshot, workUnits, paidLeaveUnits, workDate, ...rest } = day;
  void _snapshot;
  return { ...rest, workDate: workDate.toISOString().slice(0, 10), workUnits: Number(workUnits), paidLeaveUnits: Number(paidLeaveUnits) };
}

@Injectable()
export class AttendanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly calculation: AttendanceCalculationService,
    private readonly dataScope: DataScopeService
  ) {}

  // GET /attendance (AT-02): engine results for people in the caller's scope, newest first.
  async findDays(user: AuthenticatedUser, query: AttendanceListQueryDto) {
    const timeZone = await this.calculation.timezone();
    const to = query.to ?? localDate(Date.now(), timeZone);
    const from = query.from ?? addDays(to, -30);
    if (to < from) throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu.");

    const scope = await this.dataScope.resolve(user, ATTENDANCE_VIEW_PERMISSIONS);
    const where: Prisma.AttendanceDayWhereInput = {
      workDate: { gte: dbDate(from), lte: dbDate(to) },
      ...(query.status ? { status: query.status } : {}),
      ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      employee: {
        AND: [
          this.dataScope.employeeWhere(scope),
          query.departmentId ? { departmentId: query.departmentId } : {},
          query.q ? { OR: [{ fullName: { contains: query.q, mode: "insensitive" } }, { code: { contains: query.q, mode: "insensitive" } }] } : {}
        ]
      }
    };
    const { skip, take } = pageArgs(query);
    const [items, total] = await Promise.all([
      this.prisma.attendanceDay.findMany({
        where,
        include: DAY_INCLUDE,
        orderBy: [sortArgs(query, DAY_SORT_FIELDS, "workDate"), { employee: { code: "asc" } }],
        skip,
        take
      }),
      this.prisma.attendanceDay.count({ where })
    ]);

    return paginated(items.map(toDayView), total, query);
  }

  // GET /attendance/me (AT-03): my own results for a range, the current month by default.
  async findMyDays(user: AuthenticatedUser, query: MyAttendanceQueryDto) {
    const employeeId = user.account?.employeeId;
    if (!employeeId) return [];

    const policy = await this.calculation.getPolicy();
    const today = localDate(Date.now(), policy.timezone);
    const from = query.from ?? `${today.slice(0, 7)}-01`;
    const to = query.to ?? today;
    if (to < from) throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu.");
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 + 1 > MAX_MY_DAYS) throw new BadRequestException(`Xem tối đa ${MAX_MY_DAYS} ngày một lần.`);
    await assertPersonalMonthsViewable(this.prisma, policy.personalTimesheetMonths, monthsBetween(from, to), today.slice(0, 7));

    const [days, leave, requestTypes] = await Promise.all([
      this.prisma.attendanceDay.findMany({
        where: { employeeId, workDate: { gte: dbDate(from), lte: dbDate(to) } },
        include: { ...DAY_INCLUDE, shift: { select: { ...DAY_INCLUDE.shift.select, requiredMinutes: true, workUnits: true } } },
        orderBy: { workDate: "asc" }
      }),
      loadPersonalAttendanceLeave(this.prisma, employeeId, dbDate(from), dbDate(to)),
      loadPersonalRequestTypes(this.prisma, employeeId, dbDate(from), dbDate(to))
    ]);
    return days.map(day => {
      const date = day.workDate.toISOString().slice(0, 10);
      const approved = requestTypes.get(date);
      return {
        ...toDayView(day),
        shift: day.shift ? { ...day.shift, workUnits: Number(day.shift.workUnits) } : null,
        leave: leave.get(date) ?? [],
        approvedRequestTypes: [...(approved?.types ?? [])].sort(),
        // Never merge disjoint periods into a fictitious continuous interval.
        approvedRequestRange: approved?.ranges.length === 1 ? approved.ranges[0] : null
      };
    });
  }

  // GET /attendance/me/days/:date (AT-24): the punches and requests behind one of my days.
  async findMyDay(user: AuthenticatedUser, date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || dbDate(date).toISOString().slice(0, 10) !== date) {
      throw new BadRequestException("Ngày không hợp lệ.");
    }
    const employeeId = user.account?.employeeId;
    if (!employeeId) return { date, punches: [], requests: [] };
    const policy = await this.calculation.getPolicy();
    const currentMonth = localDate(Date.now(), policy.timezone).slice(0, 7);
    await assertPersonalMonthsViewable(this.prisma, policy.personalTimesheetMonths, [date.slice(0, 7)], currentMonth);
    return loadPersonalDay(this.prisma, employeeId, date, policy.timezone);
  }

  // Dashboard figures for the current month, over the people in the caller's scope. The first
  // three keys keep their old meaning for existing dashboards: scheduled days, days on time, days
  // with a missing punch.
  async getSummary(user: AuthenticatedUser) {
    const timeZone = await this.calculation.timezone();
    const today = localDate(Date.now(), timeZone);
    const scope = await this.dataScope.resolve(user, [...ATTENDANCE_VIEW_PERMISSIONS, "hr.dashboard.attendance.view"]);
    const where: Prisma.AttendanceDayWhereInput = {
      workDate: { gte: dbDate(`${today.slice(0, 7)}-01`), lte: dbDate(today) },
      employee: this.dataScope.employeeWhere(scope)
    };

    const [byStatus, rawLogs, syncErrors, devices] = await Promise.all([
      this.prisma.attendanceDay.groupBy({ by: ["status"], where, _count: { _all: true } }),
      this.prisma.attendanceRawLog.count(),
      this.prisma.attendanceSyncError.count(),
      this.prisma.attendanceDevice.count({ where: { status: "active" } })
    ]);
    const count = (...statuses: AttendanceDayStatus[]) =>
      byStatus.filter((row) => statuses.includes(row.status)).reduce((total, row) => total + row._count._all, 0);
    const scheduled = count("on_time", "late", "early_leave", "late_and_early", "missing_checkin", "missing_checkout", "absent");

    return {
      from: `${today.slice(0, 7)}-01`,
      to: today,
      totalRecords: scheduled,
      validRecords: count("on_time"),
      recordsNeedReview: count("missing_checkin", "missing_checkout"),
      late: count("late", "late_and_early"),
      earlyLeave: count("early_leave", "late_and_early"),
      absent: count("absent"),
      rawLogs,
      syncErrors,
      activeDevices: devices
    };
  }

  async syncFromDevice(dto: AttendanceSyncDto) {
    if (dto.logs.length === 0) {
      return this.syncResponse(0, 0, []);
    }

    // A new device id registers itself; one HR turned off is refused (AT-19). The machine keeps its
    // punches and sends them again once it is back on.
    const known = await this.prisma.attendanceDevice.findUnique({ where: { deviceId: dto.device_id }, select: { status: true, syncFromDate: true, allowedPunches: true } });
    if (known?.status === "inactive") {
      throw new ForbiddenException("Máy chấm công này đã bị tắt trên Helios.");
    }
    const device = await this.prisma.attendanceDevice.upsert({
      where: { deviceId: dto.device_id },
      update: {
        ...(dto.store_code !== undefined ? { storeCode: dto.store_code.trim() || null } : {}),
        lastSyncAt: new Date()
      },
      create: {
        deviceId: dto.device_id,
        deviceName: dto.device_id,
        storeCode: dto.store_code?.trim() || null,
        lastSyncAt: new Date()
      }
    });

    const timeZone = await this.calculation.timezone();
    const rawCodes = Array.from(new Set(dto.logs.map((log) => log.employee_code.trim())));
    const qualifiedCodes = rawCodes.map((code) => qualifiedAttendanceCode(device.deviceId, code));
    const legacyCodes = rawCodes.filter((code) => !code.includes("."));
    const employees = await this.prisma.employee.findMany({
      where: {
        OR: [
          { code: { in: legacyCodes, mode: "insensitive" } },
          { attendanceCode: { in: [...qualifiedCodes, ...legacyCodes], mode: "insensitive" } }
        ]
      },
      select: { id: true, code: true, attendanceCode: true, status: true }
    });

    // Qualified attendance codes win. Legacy globally unique codes remain supported,
    // but a raw code already used in a machine namespace must not fall back to another person.
    type MappedEmployee = (typeof employees)[number];
    const byAttendanceCode = new Map<string, MappedEmployee[]>();
    const byLegacyCode = new Map<string, MappedEmployee[]>();
    for (const employee of employees) {
      const key = employee.attendanceCode?.toLowerCase();
      if (key) byAttendanceCode.set(key, [...(byAttendanceCode.get(key) ?? []), employee]);
      const legacy = key ?? employee.code.toLowerCase();
      byLegacyCode.set(legacy, [...(byLegacyCode.get(legacy) ?? []), employee]);
    }
    const unique = (matches?: MappedEmployee[]) => matches?.length === 1 ? matches[0] : undefined;
    const legacyCandidates = legacyCodes.filter((code) =>
      !byAttendanceCode.has(qualifiedAttendanceCode(device.deviceId, code).toLowerCase()) &&
      unique(byLegacyCode.get(code.toLowerCase()))
    );
    const reservedLegacyCodes = new Set<string>();
    for (let offset = 0; offset < legacyCandidates.length; offset += 100) {
      const batch = legacyCandidates.slice(offset, offset + 100);
      const namespaced = await this.prisma.employee.findMany({
        where: { OR: batch.map((code) => ({ attendanceCode: { endsWith: `.${code}`, mode: "insensitive" } })) },
        select: { attendanceCode: true }
      });
      for (const employee of namespaced) {
        for (const code of batch) {
          if (employee.attendanceCode?.toLowerCase().endsWith(`.${code.toLowerCase()}`)) reservedLegacyCodes.add(code.toLowerCase());
        }
      }
    }
    const employeeMap = new Map<string, (typeof employees)[number]>();
    for (const raw of rawCodes) {
      const qualified = qualifiedAttendanceCode(device.deviceId, raw);
      const namespaced = byAttendanceCode.get(qualified.toLowerCase());
      const employee = unique(namespaced) ??
        (!namespaced && !raw.includes(".") && !reservedLegacyCodes.has(raw.toLowerCase()) ? unique(byLegacyCode.get(raw.toLowerCase())) : undefined);
      if (employee) employeeMap.set(raw.toLowerCase(), employee);
    }
    // AT-44: "Mã chấm công lấy theo mã nhân sự" — the employee code wins over typed attendance codes.
    if ((await this.calculation.getPolicy()).attendanceCodeSource === "employee_code") {
      const byCode = await this.prisma.employee.findMany({ where: { code: { in: rawCodes, mode: "insensitive" } }, select: { id: true, code: true, attendanceCode: true, status: true } });
      for (const [raw, employee] of matchByEmployeeCode(rawCodes, byCode)) employeeMap.set(raw, employee);
    }

    let inserted = 0;
    let duplicated = 0;
    let ignored = 0;
    const errors: AttendanceSyncErrorResult[] = [];
    const acceptedPunches: AcceptedPunch[] = [];

    for (const log of dto.logs) {
      const employeeCode = log.employee_code.trim();
      const punchTime = parsePunchTime(log.punch_time, timeZone);

      if (!punchTime) {
        errors.push(await this.recordSyncError(device.deviceId, dto.store_code, log, null, "INVALID_PUNCH_TIME", "Thời gian chấm công không hợp lệ"));
        continue;
      }

      const employee = employeeMap.get(employeeCode.toLowerCase());
      const allowed = known?.allowedPunches ?? "both";
      if ((known?.syncFromDate && localDate(punchTime.getTime(), timeZone) < known.syncFromDate.toISOString().slice(0, 10)) || (allowed !== "both" && log.direction && log.direction !== allowed)) {
        ignored += 1;
        continue;
      }
      const direction = log.direction ?? (allowed === "in" || allowed === "out" ? allowed : null);

      if (!employee) {
        errors.push(await this.recordSyncError(device.deviceId, dto.store_code, { ...log, direction: direction ?? undefined }, punchTime, "EMPLOYEE_NOT_FOUND", `Chưa tìm thấy mã chấm công ${qualifiedAttendanceCode(device.deviceId, employeeCode)}`));
        continue;
      }

      if (employee.status === EmployeeStatus.resigned) {
        errors.push(await this.recordSyncError(device.deviceId, dto.store_code, { ...log, direction: direction ?? undefined }, punchTime, "INACTIVE_EMPLOYEE", "Nhân viên đã nghỉ việc"));
        continue;
      }

      try {
        await this.prisma.attendanceRawLog.create({
          data: {
            deviceId: device.deviceId,
            employeeId: employee.id,
            employeeCode,
            storeCode: dto.store_code?.trim() || null,
            punchTime,
            direction,
            verifyType: log.verify_type?.trim() || null,
            rawPayload: {
              device_id: dto.device_id,
              store_code: dto.store_code ?? null,
              employee_code: employeeCode,
              attendance_code: employee.attendanceCode ?? employee.code,
              punch_time: log.punch_time,
              direction,
              verify_type: log.verify_type ?? null
            } satisfies Prisma.InputJsonValue
          }
        });
        inserted += 1;
        acceptedPunches.push({ employeeId: employee.id, punchTime });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          duplicated += 1;
          acceptedPunches.push({ employeeId: employee.id, punchTime });
          continue;
        }

        throw error;
      }
    }

    await this.calculation.recalculateForPunches(acceptedPunches);

    return { ...this.syncResponse(inserted, duplicated, errors), ...(ignored ? { ignored } : {}) };
  }

  private syncResponse(inserted: number, duplicated: number, errors: AttendanceSyncErrorResult[]) {
    return {
      success: true,
      inserted,
      duplicated,
      failed: errors.length,
      errors
    };
  }

  private async recordSyncError(
    deviceId: string,
    storeCode: string | undefined,
    log: AttendanceSyncLogDto,
    punchTime: Date | null,
    errorType: string,
    message: string
  ): Promise<AttendanceSyncErrorResult> {
    const employeeCode = log.employee_code.trim();
    const existing = await this.prisma.attendanceSyncError.findFirst({
      where: {
        deviceId,
        employeeCode,
        punchTime,
        errorType
      },
      select: { id: true }
    });

    if (!existing) {
      await this.prisma.attendanceSyncError.create({
        data: {
          deviceId,
          employeeCode,
          storeCode: storeCode?.trim() || null,
          punchTime,
          errorType,
          errorMessage: message,
          rawPayload: {
            employee_code: employeeCode,
            punch_time: log.punch_time,
            direction: log.direction ?? null,
            verify_type: log.verify_type ?? null
          } satisfies Prisma.InputJsonValue
        }
      });
    }

    return {
      employee_code: employeeCode,
      punch_time: log.punch_time,
      error_type: errorType,
      message
    };
  }
}

// Device timestamps: "YYYY-MM-DD HH:mm:ss[.SSS]" with an optional offset. Without one, the time is
// read as wall-clock time in the company time zone, whatever the server's own zone is.
export function parsePunchTime(value: string, timeZone: string) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:?\d{2})?$/);
  if (!match) {
    return null;
  }

  const [, yearText, monthText, dayText, hourText, minuteText, secondText, millisecondText, zone] = match;
  const [year, month, day, hour, minute, second] = [yearText, monthText, dayText, hourText, minuteText, secondText].map(Number);
  const millisecond = Number((millisecondText ?? "0").padEnd(3, "0"));

  // Rejects dates such as 2026-02-30 or 24:00:00.
  const check = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day ||
    check.getUTCHours() !== hour ||
    check.getUTCMinutes() !== minute ||
    check.getUTCSeconds() !== second
  ) {
    return null;
  }

  if (zone) {
    const parsed = new Date(`${yearText}-${monthText}-${dayText}T${hourText}:${minuteText}:${secondText}.${String(millisecond).padStart(3, "0")}${zone}`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return new Date(zonedInstant(`${yearText}-${monthText}-${dayText}`, hour * 60 + minute, timeZone) + second * 1000 + millisecond);
}
