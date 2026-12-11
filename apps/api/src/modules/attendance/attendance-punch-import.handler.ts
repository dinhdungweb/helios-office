import {assertTemplateImportWritable} from "./attendance-template-import-lock";
import {attendanceImportRange} from "./attendance-template-import-range";
import { Injectable, OnModuleInit } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { CellValue, ImportHandler, RowValidation, SheetColumn, SheetRow, TransferContext } from "../../common/import-export/import-export.types";
import { textCell } from "../../common/import-export/spreadsheet";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { AttendancePeriodService, monthBounds } from "./attendance-period.service";
import { parseImportMonth, WORKDAY_IMPORT_PERMISSIONS } from "./attendance-workday-import.handler";
import { addDays, localDate, zonedInstant } from "./engine/zoned-time";

// AT-40, 1Office Chấm công → Import: "Import chốt vân tay" (a month grid of punch times per person)
// and "Import chốt vân tay (Máy chấm công)" / "Import Log vân tay" (one punch per row, as a machine
// sends it). Imported punches are raw logs with source "import"; the days are recalculated.

export type Direction = "in" | "out" | null;
export type PunchTime = { minute: number; second: number; direction: Direction };

const DAY_COLUMNS: SheetColumn[] = Array.from({ length: 31 }, (_, index) => ({
  key: `d${index + 1}`,
  header: String(index + 1),
  aliases: [String(index + 1).padStart(2, "0"), `Ngày ${index + 1}`],
  width: 12,
  ...(index === 0 ? { example: "07:58V 17:05R" } : index === 1 ? { example: "08:02 12:00 13:00 17:30" } : index === 2 ? { example: "x" } : {})
}));

const GRID_COLUMNS: SheetColumn[] = [
  { key: "stt", header: "STT", width: 6 },
  { key: "code", header: "Mã nhân sự/Mã chấm công", required: true, aliases: ["Mã nhân sự", "Mã chấm công", "Mã NV"], example: "NV001", width: 18 },
  { key: "fullName", header: "Họ và tên", aliases: ["Họ tên"], width: 24 },
  { key: "department", header: "Phòng ban", width: 22 },
  { key: "month", header: "Tháng", required: true, aliases: ["Tháng (MM/YYYY)"], example: "12/2026", width: 10 },
  ...DAY_COLUMNS
];

const LOG_COLUMNS: SheetColumn[] = [
  { key: "stt", header: "STT", width: 6 },
  { key: "code", header: "Mã chấm công", required: true, aliases: ["Mã nhân sự", "Mã NV", "Mã nhân sự/Mã chấm công"], example: "NV001", width: 16 },
  { key: "fullName", header: "Họ và tên", aliases: ["Họ tên"], width: 24 },
  { key: "department", header: "Phòng ban", width: 22 },
  { key: "punchTime", header: "Thời gian chốt vân tay", required: true, aliases: ["Thời gian chốt", "Thời gian"], example: "20/01/2026 08:30:25", width: 22 },
  { key: "deviceCode", header: "Mã máy", width: 14 },
  { key: "ip", header: "Địa chỉ IP của máy", aliases: ["IP", "Địa chỉ IP"], width: 16 },
  { key: "direction", header: "Loại chốt", aliases: ["Loại chốt (V/R)"], example: "V", width: 10 }
];

// "07:30", "07:30:15", "07:30V", "11:30R" — V = vào (in), R = ra (out).
export function parsePunchToken(token: string): PunchTime | null {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?([VvRr])?$/.exec(token.trim());
  if (!match) return null;
  const [hour, minute, second] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  if (hour > 23 || minute > 59 || second > 59) return null;
  const direction = !match[4] ? null : match[4].toUpperCase() === "V" ? "in" : "out";
  return { minute: hour * 60 + minute, second, direction };
}

// One day cell of the grid: undefined when empty, "clear" for x, the times, or an error text.
export function parsePunchCell(value: CellValue): PunchTime[] | "clear" | string | undefined {
  if (value === null || value === undefined) return undefined;
  // A cell typed as a time in Excel arrives as a date on 1899-12-30, wall clock in UTC.
  if (value instanceof Date) return [{ minute: value.getUTCHours() * 60 + value.getUTCMinutes(), second: value.getUTCSeconds(), direction: null }];
  if (typeof value === "number") {
    if (!(value >= 0 && value < 1)) return "giờ phải có dạng Giờ:phút hoặc Giờ:phút:giây";
    const seconds = Math.round(value * 86_400);
    return [{ minute: Math.floor(seconds / 60), second: seconds % 60, direction: null }];
  }
  const text = String(value).trim();
  if (!text) return undefined;
  if (text.toLowerCase() === "x") return "clear";
  const tokens = text.split(/[\s,;]+/).filter(Boolean);
  const times = tokens.map(parsePunchToken);
  const bad = tokens.find((_, index) => !times[index]);
  if (bad) return `"${bad}" không phải giờ dạng Giờ:phút, Giờ:phút:giây (có thể thêm V hoặc R)`;
  return (times as PunchTime[]).sort((a, b) => a.minute * 60 + a.second - (b.minute * 60 + b.second));
}

// "20/01/2026 08:30:25", "20/01/2026 08:30", "2026-01-20 08:30:25" or a date-time cell → the local
// date and second of day; null when unreadable.
export function parseLogTime(value: CellValue): { date: string; minute: number; second: number } | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return { date: value.toISOString().slice(0, 10), minute: value.getUTCHours() * 60 + value.getUTCMinutes(), second: value.getUTCSeconds() };
  }
  const text = textCell(value);
  if (!text) return null;
  const vn = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(text);
  const parts = vn ? [vn[3], vn[2], vn[1], vn[4], vn[5], vn[6]] : iso ? [iso[1], iso[2], iso[3], iso[4], iso[5], iso[6]] : null;
  if (!parts) return null;
  const [year, month, day, hour, minute, second] = parts.map((part) => Number(part ?? 0));
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day || hour > 23 || minute > 59 || second > 59) return null;
  return { date: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`, minute: hour * 60 + minute, second };
}

export function parseDirection(value: CellValue): Direction | "invalid" {
  const text = textCell(value)?.toUpperCase();
  if (!text) return null;
  return text === "V" || text === "VÀO" || text === "IN" ? "in" : text === "R" || text === "RA" || text === "OUT" ? "out" : "invalid";
}

type Person = { id: string; code: string; attendanceCode: string | null };

// "Hệ thống sẽ ưu tiên mã chấm công trước": an attendance code (with or without the machine prefix)
// wins over an employee code. Only people HR may change are found.
export async function findPeople(prisma: PrismaService, scopes: DataScopeService, context: TransferContext, codes: string[]) {
  const unique = [...new Set(codes.filter(Boolean))];
  if (!unique.length) return { byAttendanceCode: new Map<string, Person>(), byCode: new Map<string, Person>() };
  const people = await prisma.employee.findMany({
    where: { AND: [scopes.employeeWhere(context.scope), { OR: [{ code: { in: unique, mode: "insensitive" } }, { attendanceCode: { in: unique, mode: "insensitive" } }, ...unique.map((code) => ({ attendanceCode: { endsWith: `.${code}`, mode: "insensitive" as const } }))] }] },
    select: { id: true, code: true, attendanceCode: true }
  });
  const byAttendanceCode = new Map<string, Person>();
  const byCode = new Map<string, Person>();
  for (const person of people) {
    byCode.set(person.code.toLowerCase(), person);
    if (person.attendanceCode) byAttendanceCode.set(person.attendanceCode.toLowerCase(), person);
  }
  return { byAttendanceCode, byCode };
}

export function resolvePerson(maps: Awaited<ReturnType<typeof findPeople>>, code: string, deviceCode?: string | null) {
  const key = code.toLowerCase();
  return (deviceCode ? maps.byAttendanceCode.get(`${deviceCode.toLowerCase()}.${key}`) : undefined) ?? maps.byAttendanceCode.get(key) ?? maps.byCode.get(key) ?? null;
}

type GridDay = { date: string; times: PunchTime[] | "clear" };
type GridRow = { employeeId: string; employeeCode: string; month: string; days: GridDay[] };

@Injectable()
export class AttendancePunchGridImportHandler implements ImportHandler<GridRow>, OnModuleInit {
  readonly type = "attendance-punches";
  readonly title = "Import chốt vân tay";
  readonly permissionKeys = WORKDAY_IMPORT_PERMISSIONS;
  readonly columns = GRID_COLUMNS;

  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly periods: AttendancePeriodService,
    private readonly calculation: AttendanceCalculationService,
    private readonly registry: ImportExportRegistry
  ) {}

  onModuleInit() {
    this.registry.registerImport(this);
  }

  async validate(rows: SheetRow[], context: TransferContext): Promise<RowValidation<GridRow>[]> {
    const maps = await findPeople(this.prisma, this.scopes, context, rows.map((row) => textCell(row.values.code) ?? ""));
    const locked = await this.periods.lockedMonths(rows.map((row) => parseImportMonth(row.values.month)).filter((month): month is string => Boolean(month)));
    const seen = new Set<string>();
    return rows.map((row) => {
      const errors: Array<{ column?: string; message: string }> = [];
      const code = textCell(row.values.code);
      const person = code ? resolvePerson(maps, code) : null;
      if (!person) errors.push({ column: "code", message: "Mã nhân sự/Mã chấm công không tồn tại hoặc ngoài phạm vi được sửa." });
      const month = parseImportMonth(row.values.month);
      if (!month) errors.push({ column: "month", message: "Tháng phải có dạng MM/YYYY." });
      else if (locked.has(month)) errors.push({ column: "month", message: `Kỳ công ${Number(month.slice(5))}/${month.slice(0, 4)} đã chốt.` });
      if (person && month) {
        if (seen.has(`${person.id}:${month}`)) errors.push({ column: "code", message: "Nhân sự này đã có dòng khác cho cùng tháng trong file." });
        seen.add(`${person.id}:${month}`);
      }
      const days: GridDay[] = [];
      const lastDay = month ? Number(monthBounds(month).to.slice(8)) : 31;
      for (let day = 1; day <= 31; day += 1) {
        const parsed = parsePunchCell(row.values[`d${day}`] ?? null);
        if (parsed === undefined) continue;
        if (typeof parsed === "string" && parsed !== "clear") errors.push({ column: `d${day}`, message: `Ngày ${day}: ${parsed}.` });
        else if (day > lastDay) errors.push({ column: `d${day}`, message: `Tháng này không có ngày ${day}.` });
        else if (month) days.push({ date: `${month}-${String(day).padStart(2, "0")}`, times: parsed });
      }
      if (!errors.length && !days.length) errors.push({ message: "Dòng chưa có giờ chốt vân tay nào." });
      return errors.length || !person || !month
        ? { row: row.row, errors }
        : { row: row.row, data: { employeeId: person.id, employeeCode: person.attendanceCode ?? person.code, month, days } };
    });
  }

  async commit(rows: Array<{ row: number; data: GridRow }>, context: TransferContext) {
    const timeZone = await this.calculation.timezone();
    const months = [...new Set(rows.map(({ data }) => data.month))];
    await this.periods.assertOpen(months.map((month) => `${month}-01`));
    let created = 0;
    const removedLogs: Array<{ employeeId: string; punchTime: string; deviceId: string | null; source: string }> = [];
    await this.prisma.$transaction(async (tx) => {
      await assertTemplateImportWritable(tx,context);
      for (const { data } of rows) {
        for (const day of data.days) {
          // "Những ngày có dữ liệu trong file sẽ được xóa đi, cập nhật mới theo file import".
          const start = new Date(zonedInstant(day.date, 0, timeZone));
          const end = new Date(zonedInstant(addDays(day.date, 1), 0, timeZone));
          // Kept in the audit entry, so a replaced machine punch can still be looked up.
          const replaced = await tx.attendanceRawLog.findMany({ where: { employeeId: data.employeeId, punchTime: { gte: start, lt: end } }, select: { id: true, punchTime: true, deviceId: true, source: true } });
          if (replaced.length) {
            await tx.attendanceRawLog.deleteMany({ where: { id: { in: replaced.map((log) => log.id) } } });
            removedLogs.push(...replaced.map((log) => ({ employeeId: data.employeeId, punchTime: log.punchTime.toISOString(), deviceId: log.deviceId, source: log.source })));
          }
          if (day.times === "clear") continue;
          await tx.attendanceRawLog.createMany({
            data: day.times.map((time) => ({
              employeeId: data.employeeId,
              employeeCode: data.employeeCode,
              punchTime: new Date(zonedInstant(day.date, time.minute, timeZone) + time.second * 1000),
              source: "import",
              direction: time.direction,
              verifyType: "import"
            }))
          });
          created += day.times.length;
        }
      }
      for (const month of months) {
        const people = rows.filter(({ data }) => data.month === month);
        const ids = new Set(people.map(({ data }) => data.employeeId));
        await tx.auditLog.create({ data: {
          actorId: context.employeeId ?? undefined,
          actorAccountId: context.accountId,
          action: "attendance.import_punches",
          entityType: "AttendancePeriod",
          entityId: month,
          beforeValue: { removed: removedLogs.filter((log) => ids.has(log.employeeId) && localDate(Date.parse(log.punchTime), timeZone).startsWith(month)) },
          afterValue: { people: people.length, days: people.reduce((sum, { data }) => sum + data.days.length, 0), employeeIds: [...ids] }
        } });
      }
    }, { timeout: 60_000 });
    for (const month of months) {
      const { from, to } = monthBounds(month);
      await this.calculation.recalculate({ ...attendanceImportRange(context,from,to), employeeIds: [...new Set(rows.filter(({ data }) => data.month === month).map(({ data }) => data.employeeId))], source: "manual" });
    }
    return { people: rows.length, punches: created, removed: removedLogs.length };
  }
}

type LogRow = { employeeId: string; employeeCode: string; date: string; minute: number; second: number; deviceId: string | null; deviceCode: string | null; ip: string | null; direction: Direction };

@Injectable()
export class AttendancePunchLogImportHandler implements ImportHandler<LogRow>, OnModuleInit {
  readonly type = "attendance-punch-logs";
  readonly title = "Import Log vân tay";
  readonly permissionKeys = WORKDAY_IMPORT_PERMISSIONS;
  readonly columns = LOG_COLUMNS;

  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly periods: AttendancePeriodService,
    private readonly calculation: AttendanceCalculationService,
    private readonly registry: ImportExportRegistry
  ) {}

  onModuleInit() {
    this.registry.registerImport(this);
  }

  async validate(rows: SheetRow[], context: TransferContext): Promise<RowValidation<LogRow>[]> {
    const maps = await findPeople(this.prisma, this.scopes, context, rows.map((row) => textCell(row.values.code) ?? ""));
    const deviceCodes = [...new Set(rows.map((row) => textCell(row.values.deviceCode)).filter((code): code is string => Boolean(code)))];
    const devices = deviceCodes.length ? await this.prisma.attendanceDevice.findMany({ where: { deviceId: { in: deviceCodes, mode: "insensitive" } }, select: { deviceId: true, allowedPunches: true } }) : [];
    const byDevice = new Map(devices.map((device) => [device.deviceId.toLowerCase(), device]));
    const times = rows.map((row) => parseLogTime(row.values.punchTime));
    const locked = await this.periods.lockedMonths(times.filter((time): time is NonNullable<typeof time> => Boolean(time)).map((time) => time.date.slice(0, 7)));
    return rows.map((row, index) => {
      const errors: Array<{ column?: string; message: string }> = [];
      const code = textCell(row.values.code);
      const deviceCode = textCell(row.values.deviceCode);
      const device = deviceCode ? byDevice.get(deviceCode.toLowerCase()) ?? null : null;
      const person = code ? resolvePerson(maps, code, device?.deviceId ?? deviceCode) : null;
      if (!person) errors.push({ column: "code", message: "Mã chấm công/Mã nhân sự không tồn tại hoặc ngoài phạm vi được sửa." });
      const time = times[index];
      if (!time) errors.push({ column: "punchTime", message: "Thời gian chốt phải có dạng Ngày/tháng/năm Giờ:phút:giây, ví dụ 20/01/2026 08:30:25." });
      else if (locked.has(time.date.slice(0, 7))) errors.push({ column: "punchTime", message: `Kỳ công ${Number(time.date.slice(5, 7))}/${time.date.slice(0, 4)} đã chốt.` });
      const parsed = parseDirection(row.values.direction);
      if (parsed === "invalid") errors.push({ column: "direction", message: "Loại chốt chỉ nhận V (vào) hoặc R (ra), hoặc để trống." });
      // Blank: as the machine is set (one-way machines), else unlabelled.
      const direction = parsed === "invalid" ? null : parsed ?? (device?.allowedPunches === "in" || device?.allowedPunches === "out" ? device.allowedPunches : null);
      return errors.length || !person || !time
        ? { row: row.row, errors }
        : { row: row.row, data: { employeeId: person.id, employeeCode: code!, date: time.date, minute: time.minute, second: time.second, deviceId: device?.deviceId ?? null, deviceCode, ip: textCell(row.values.ip), direction } };
    });
  }

  async commit(rows: Array<{ row: number; data: LogRow }>, context: TransferContext) {
    const timeZone = await this.calculation.timezone();
    const dates = [...new Set(rows.map(({ data }) => data.date))];
    await this.periods.assertOpen(dates);
    const punches = rows.map(({ data }) => ({ ...data, punchTime: new Date(zonedInstant(data.date, data.minute, timeZone) + data.second * 1000) }));
    // The same person at the same instant is one punch, whether it came from a machine or a file.
    const existing = await this.prisma.attendanceRawLog.findMany({
      where: { OR: punches.map((punch) => ({ employeeId: punch.employeeId, punchTime: punch.punchTime })) },
      select: { employeeId: true, punchTime: true }
    });
    const taken = new Set(existing.map((log) => `${log.employeeId}|${log.punchTime.getTime()}`));
    const fresh = punches.filter((punch) => {
      const key = `${punch.employeeId}|${punch.punchTime.getTime()}`;
      if (taken.has(key)) return false;
      taken.add(key);
      return true;
    });
    await this.prisma.$transaction(async (tx) => {
      await assertTemplateImportWritable(tx,context);
      await tx.attendanceRawLog.createMany({
        data: fresh.map((punch) => ({
          deviceId: punch.deviceId,
          employeeId: punch.employeeId,
          employeeCode: punch.employeeCode,
          punchTime: punch.punchTime,
          source: "import",
          direction: punch.direction,
          verifyType: "import",
          ipAddress: punch.ip,
          rawPayload: punch.deviceCode && !punch.deviceId ? ({ deviceCode: punch.deviceCode } as Prisma.InputJsonValue) : Prisma.JsonNull
        }))
      });
      // One entry per month, so it shows in that month's Lịch sử.
      for (const month of [...new Set(punches.map((punch) => punch.date.slice(0, 7)))]) {
        const own = punches.filter((punch) => punch.date.startsWith(month));
        const created = fresh.filter((punch) => punch.date.startsWith(month));
        await tx.auditLog.create({ data: {
          actorId: context.employeeId ?? undefined,
          actorAccountId: context.accountId,
          action: "attendance.import_punch_logs",
          entityType: "AttendancePeriod",
          entityId: month,
          afterValue: { rows: own.length, created: created.length, duplicated: own.length - created.length, employeeIds: [...new Set(created.map((punch) => punch.employeeId))] }
        } });
      }
    }, { timeout: 60_000 });
    // Punches near midnight may count on the day before (night shifts).
    const byPerson = new Map<string, string[]>();
    for (const punch of fresh) byPerson.set(punch.employeeId, [...(byPerson.get(punch.employeeId) ?? []), localDate(punch.punchTime.getTime(), timeZone)]);
    for (const [employeeId, days] of byPerson) {
      const sorted = [...new Set(days)].sort();
      await this.calculation.recalculate({ ...attendanceImportRange(context,addDays(sorted[0], -1),sorted[sorted.length - 1]), employeeIds: [employeeId], source: "manual" });
    }
    return { rows: rows.length, punches: fresh.length, duplicated: punches.length - fresh.length };
  }
}
