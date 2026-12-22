import { createHash, randomUUID } from "node:crypto";
import { calendarRows, expandCalendar } from "./holiday-calendar";
import type { HolidayBatchDto } from "./holiday-batch.dto";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { HolidayType, Prisma, type Holiday } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { ATTENDANCE_SETUP_PERMISSION } from "../attendance/automatic-attendance.permissions";
import type { AuthenticatedUser } from "../auth/auth.types";
import { canCreateHoliday } from "./holiday-create-access";
import type { CreateHolidayDto, UpdateHolidayDto } from "./holidays.dto";

// Solar public holidays fixed by the Labour Code 2019, Article 112. Lunar ones (Tết Nguyên đán, Giỗ
// Tổ) and the day next to National Day move every year; HR enters those from the government schedule.
export const FIXED_SOLAR_HOLIDAYS = [
  { month: 1, day: 1, name: "Tết Dương lịch" },
  { month: 4, day: 30, name: "Ngày Chiến thắng" },
  { month: 5, day: 1, name: "Quốc tế Lao động" },
  { month: 9, day: 2, name: "Quốc khánh" },
] as const;

// Holidays are calendar dates with no time zone; they are kept as UTC midnight in a DATE column.
export function parseCalendarDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new BadRequestException(`Ngày không hợp lệ: ${value}`);
  }
  return date;
}

function toView(holiday: Holiday) {
  const { scopeKey, ...record } = holiday;
  void scopeKey;
  return { ...record, date: holiday.date.toISOString().slice(0, 10) };
}

// Holidays, make-up working days and company days off (AT-10). Changing one recalculates the
// attendance of that date once the engine exists (AT-12).
@Injectable()
export class HolidaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly recalc: AttendanceRecalcService,
    private readonly dataScope: DataScopeService,
  ) {}

  // AT-48: when the policy names scopes, only attendance managers of those scopes may create days off.
  async assertCanCreate(user: AuthenticatedUser) {
    const policy = await this.prisma.attendancePolicy.findUnique({
      where: { id: "default" },
      select: { holidayCreateScopes: true },
    });
    const allowed = policy?.holidayCreateScopes ?? [];
    if (!allowed.length) return;
    const scope = await this.dataScope.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    if (!canCreateHoliday(allowed, scope.level)) {
      throw new ForbiddenException("Bạn không có quyền quản lý chấm công phù hợp để tạo mới ngày nghỉ.");
    }
  }

  async listWithCreators(user: AuthenticatedUser, manage: boolean) {
    let canCreate = manage;
    if (manage) {
      try {
        await this.assertCanCreate(user);
      } catch (error) {
        if (!(error instanceof ForbiddenException)) throw error;
        canCreate = false;
      }
    }
    const holidays = await this.prisma.holiday.findMany({ orderBy: [{ date: "desc" }, { id: "asc" }] });
    const logs = await this.prisma.auditLog.findMany({
      where: { entityType: "Holiday", action: "holiday.create", entityId: { in: holidays.map((h) => h.id) } },
      select: { entityId: true, actorAccount: { select: { displayName: true } } },
    });
    const names = new Map(logs.map((log) => [log.entityId, log.actorAccount?.displayName]));
    const select = { id: true, name: true } as const;
    const orderBy = { name: "asc" } as const;
    const target = (key: "departmentIds" | "positionIds" | "jobTitleIds") =>
      manage ? {} : { id: { in: holidays.flatMap((h) => h[key]) } };
    const [departments, positions, jobTitles] = await Promise.all([
      this.prisma.department.findMany({ where: target("departmentIds"), select, orderBy }),
      this.prisma.jobPosition.findMany({ where: target("positionIds"), select, orderBy }),
      this.prisma.jobTitle.findMany({ where: target("jobTitleIds"), select, orderBy }),
    ]);
    const options = (rows: { id: string; name: string }[]) => rows.map((r) => ({ value: r.id, label: r.name }));
    return {
      manage,
      canCreate,
      targets: {
        departmentIds: options(departments),
        positionIds: options(positions),
        jobTitleIds: options(jobTitles),
      },
      rows: holidays.map((h) => ({ ...toView(h), creator: names.get(h.id) ?? null })),
    };
  }

  private async checkTargets(rows: CreateHolidayDto[]) {
    const unique = (key: "departmentIds" | "positionIds" | "jobTitleIds") => [
      ...new Set(rows.flatMap((row) => row[key] ?? [])),
    ];
    const departments = unique("departmentIds"),
      positions = unique("positionIds"),
      titles = unique("jobTitleIds");
    const counts = await Promise.all([
      departments.length ? this.prisma.department.count({ where: { id: { in: departments } } }) : 0,
      positions.length ? this.prisma.jobPosition.count({ where: { id: { in: positions } } }) : 0,
      titles.length ? this.prisma.jobTitle.count({ where: { id: { in: titles } } }) : 0,
    ]);
    if (counts[0] !== departments.length || counts[1] !== positions.length || counts[2] !== titles.length)
      throw new BadRequestException("Phòng ban, vị trí hoặc chức vụ không còn hợp lệ.");
  }

  async createBatch(dto: HolidayBatchDto, actorId?: string, replacing?: string) {
    await this.checkTargets(dto.rows);
    const rows = dto.rows.flatMap((row) => {
      const first = parseCalendarDate(row.date).getUTCFullYear();
      const end = row.repeatUntil ?? first;
      if (row.annual && row.repeatUntil) throw new BadRequestException("Chỉ chọn một kiểu lặp.");
      if (first < 2000 || end < first || end > 2100 || row.name.trim().length < 2)
        throw new BadRequestException("Kiểm tra lý do và năm kết thúc.");
      const dates = [];
      for (let year = first; year <= end; year++) {
        if (row.date.endsWith("-02-29") && new Date(Date.UTC(year, 2, 0)).getUTCDate() !== 29) continue;
        dates.push({
          ...this.data({ ...row, date: year + row.date.slice(4) }),
          repeatUntil: row.repeatUntil ?? null,
        });
      }
      return dates;
    });
    if (
      rows.length > 100 ||
      new Set(rows.map((row) => row.date.toISOString() + ":" + row.scopeKey)).size !== rows.length
    )
      throw new BadRequestException("Các dòng trùng ngày, giờ và phạm vi hoặc vượt 100 ngày.");
    const result = await this.prisma
      .$transaction(
        async (tx) => {
          const original = replacing ? await tx.holiday.findUnique({ where: { id: replacing } }) : null;
          if (replacing && !original) throw new NotFoundException("Ngày nghỉ không còn tồn tại.");
          const before = original?.groupId
            ? await tx.holiday.findMany({ where: { groupId: original.groupId } })
            : original
              ? [original]
              : [];
          const groupId = original?.groupId ?? randomUUID();
          if (before.length) await tx.holiday.deleteMany({ where: { id: { in: before.map((h) => h.id) } } });
          const holidays = rows.length
            ? await tx.holiday.createManyAndReturn({
                data: rows.map((row, index) => ({
                  ...row,
                  groupId,
                  ...(index === 0 && original ? { id: original.id, createdAt: original.createdAt } : {}),
                })),
              })
            : [];
          const beforeMap = new Map(before.map((h) => [h.id, h]));
          const afterMap = new Map(holidays.map((h) => [h.id, h]));
          const ids = [...new Set([...beforeMap.keys(), ...afterMap.keys()])];
          await tx.auditLog.createMany({
            data: ids.map((id) => ({
              ...this.audit.contextFields(),
              actorId,
              entityType: "Holiday",
              entityId: id,
              action: !afterMap.has(id) ? "holiday.delete" : beforeMap.has(id) ? "holiday.update" : "holiday.create",
              beforeValue: beforeMap.has(id) ? JSON.parse(JSON.stringify(beforeMap.get(id))) : undefined,
              afterValue: afterMap.has(id) ? JSON.parse(JSON.stringify(afterMap.get(id))) : undefined,
            })),
          });
          return { before, holidays };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      .catch((error: unknown) => {
        throw this.uniqueDate(error);
      });
    const changed = [...result.before, ...result.holidays];
    const today = new Date().toISOString().slice(0, 10);
    const all = [
      ...new Set(
        [...changed, ...expandCalendar(changed, "2000-01-01", today)].map((row) =>
          row.date.toISOString().slice(0, 10),
        ),
      ),
    ];
    for (const month of new Set(all.map((d) => d.slice(0, 7))))
      await this.recalc.holidaysChanged(
        all.filter((d) => d.startsWith(month)),
        actorId,
      );
    return result.holidays.map(toView);
  }

  async findByYear(year = new Date().getFullYear()) {
    const holidays = await calendarRows(this.prisma, year + "-01-01", year + "-12-31");
    return holidays.map(toView);
  }

  async create(dto: CreateHolidayDto, actorId?: string) {
    await this.checkTargets([dto]);
    const holiday = await this.prisma.holiday.create({ data: this.data(dto) }).catch((error: unknown) => {
      throw this.uniqueDate(error);
    });
    await this.writeAudit("holiday.create", holiday.id, null, holiday, actorId);
    await this.recalc.holidaysChanged([dto.date], actorId);
    return toView(holiday);
  }

  async update(id: string, dto: UpdateHolidayDto, actorId?: string) {
    const before = await this.find(id);
    if (before.groupId || before.annual) throw new BadRequestException("Sửa nhóm ngày tại Quản lý ngày nghỉ.");
    const merged = {
      annual: before.annual,
      startMinute: before.startMinute,
      endMinute: before.endMinute,
      departmentIds: before.departmentIds,
      positionIds: before.positionIds,
      jobTitleIds: before.jobTitleIds,
      exceptional: before.exceptional,
      date: before.date.toISOString().slice(0, 10),
      name: before.name,
      type: before.type,
      paid: before.paid,
      note: before.note,
      ...dto,
    };

    await this.checkTargets([merged]);
    const holiday = await this.prisma.holiday
      .update({
        where: { id },
        data: {
          ...this.data(merged),
          ...(dto.date && dto.date !== before.date.toISOString().slice(0, 10) ? { repeatUntil: null } : {}),
        },
      })
      .catch((error: unknown) => {
        throw this.uniqueDate(error);
      });
    await this.writeAudit("holiday.update", id, before, holiday, actorId);
    await this.recalc.holidaysChanged([...new Set([before.date.toISOString().slice(0, 10), merged.date])], actorId);
    return toView(holiday);
  }

  async remove(id: string, actorId?: string) {
    const holiday = await this.find(id);
    if (holiday.groupId || holiday.annual) throw new BadRequestException("Xóa nhóm ngày tại Quản lý ngày nghỉ.");
    await this.prisma.holiday.delete({ where: { id } });
    await this.writeAudit("holiday.delete", id, holiday, null, actorId);
    await this.recalc.holidaysChanged([holiday.date.toISOString().slice(0, 10)], actorId);
    return { id, deleted: true };
  }

  // Adds the fixed solar holidays of a year, leaving dates that already have an entry alone.
  async addFixedHolidays(year: number, actorId?: string) {
    const result = await this.prisma.holiday.createMany({
      data: FIXED_SOLAR_HOLIDAYS.map((holiday) => ({
        date: parseCalendarDate(
          `${year}-${String(holiday.month).padStart(2, "0")}-${String(holiday.day).padStart(2, "0")}`,
        ),
        name: holiday.name,
        type: HolidayType.holiday,
        paid: true,
      })),
      skipDuplicates: true,
    });
    await this.writeAudit("holiday.add_fixed", String(year), null, { year, added: result.count }, actorId);
    if (result.count > 0) {
      await this.recalc.holidaysChanged(
        FIXED_SOLAR_HOLIDAYS.map(
          (holiday) => `${year}-${String(holiday.month).padStart(2, "0")}-${String(holiday.day).padStart(2, "0")}`,
        ),
        actorId,
      );
    }
    return { year, added: result.count };
  }

  private data(dto: CreateHolidayDto) {
    const type = dto.type ?? HolidayType.holiday;
    const startMinute = dto.startMinute ?? null,
      endMinute = dto.endMinute ?? null;
    if (
      (startMinute === null) !== (endMinute === null) ||
      (startMinute !== null && endMinute !== null && startMinute >= endMinute)
    )
      throw new BadRequestException("Kiểm tra giờ bắt đầu và kết thúc.");
    const selectors = [dto.departmentIds, dto.positionIds, dto.jobTitleIds].map((ids) => [...(ids ?? [])].sort());
    const scopeKey =
      selectors.some((ids) => ids.length) || startMinute !== null
        ? createHash("sha256")
            .update(JSON.stringify([...selectors, startMinute, endMinute]))
            .digest("hex")
        : "";
    return {
      annual: !!dto.annual,
      scopeKey,
      startMinute,
      endMinute,
      departmentIds: dto.departmentIds ?? [],
      positionIds: dto.positionIds ?? [],
      jobTitleIds: dto.jobTitleIds ?? [],
      exceptional: type === HolidayType.company_off && !!dto.exceptional,
      date: parseCalendarDate(dto.date),
      name: dto.name.trim(),
      type,
      // A make-up working day is worked, so "paid" does not apply to it.
      paid: type === HolidayType.compensatory_workday ? false : (dto.paid ?? true),
      note: dto.note?.trim() || null,
    };
  }

  private async find(id: string) {
    const holiday = await this.prisma.holiday.findUnique({ where: { id } });
    if (!holiday) throw new NotFoundException(`Holiday ${id} was not found`);
    return holiday;
  }

  private uniqueDate(error: unknown) {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
      ? new ConflictException("Ngày này đã có trong lịch nghỉ lễ.")
      : error;
  }

  private async writeAudit(action: string, entityId: string, before: unknown, after: unknown, actorId?: string) {
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action,
        entityType: "Holiday",
        entityId,
        beforeValue: before === null ? undefined : (JSON.parse(JSON.stringify(before)) as Prisma.InputJsonValue),
        afterValue: after === null ? undefined : (JSON.parse(JSON.stringify(after)) as Prisma.InputJsonValue),
      },
    });
  }
}
