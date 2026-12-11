import {assertTemplateImportWritable} from "./attendance-template-import-lock";
import {attendanceImportRange} from "./attendance-template-import-range";
import { Injectable, OnModuleInit } from "@nestjs/common";
import { AttendanceAdjustmentType, Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { CellValue, ImportHandler, MappingField, RowValidation, SheetRow, TransferContext } from "../../common/import-export/import-export.types";
import { textCell } from "../../common/import-export/spreadsheet";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { AttendancePeriodService, monthBounds } from "./attendance-period.service";
import { findPeople, resolvePerson } from "./attendance-punch-import.handler";
import { WORKDAY_IMPORT_PERMISSIONS } from "./attendance-workday-import.handler";

// AT-40 "Import thông số công theo ngày" (1Office Chấm công → Import): the file has no fixed
// headers — HR says which rows to read and which column holds each figure. One row is one person
// and one day; the figures given replace what the engine worked out, as an HR manual change.

export const DAY_FIELDS_IMPORT_REASON = "Import thông số công theo ngày";

// Trial's field list, less the figures Helios does not keep (tiền phạt / công phạt, làm thêm tách
// theo loại ngày và ca đêm, giờ làm thêm vượt ngưỡng, số ngày nghỉ phép, công ăn).
export const DAY_FIELDS: readonly MappingField[] = [
  { key: "code", label: "Mã nhân sự", required: true },
  { key: "date", label: "Ngày", required: true },
  { key: "lateMinutes", label: "Số phút đi muộn" },
  { key: "earlyMinutes", label: "Số phút về sớm" },
  { key: "workUnits", label: "Công làm việc trong ngày" },
  { key: "workedHours", label: "Giờ làm việc thực tính" },
  { key: "workedMinutes", label: "Phút làm việc thực tính" },
  { key: "overtimeHours", label: "Giờ làm thêm trong ngày" },
  { key: "overtimeMinutes", label: "Phút làm thêm trong ngày" }
];

const MAX_MINUTES = 24 * 60;

// "20/01/2026", "2026-01-20" or an Excel date cell.
export function parseDayDate(value: CellValue): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = textCell(value);
  if (!text) return null;
  const match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text) ?? /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = text.includes("/") || /^\d{1,2}-/.test(text) ? [Number(match[3]), Number(match[2]), Number(match[1])] : [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

// A figure cell: undefined when empty, the number, or an error text.
export function parseNumberCell(value: CellValue, max: number, decimals: number): number | string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim().replace(",", ".");
  if (!text) return undefined;
  const number = Number(text);
  if (!Number.isFinite(number) || number < 0 || number > max) return `phải là số từ 0 đến ${max}`;
  const step = 10 ** decimals;
  if (Math.round(number * step) !== number * step) return decimals === 0 ? "phải là số nguyên" : `tối đa ${decimals} chữ số thập phân`;
  return number;
}

type Figures = { lateMinutes?: number; earlyMinutes?: number; workUnits?: number; workedMinutes?: number; overtimeMinutes?: number };
type ImportRow = { employeeId: string; date: string } & Figures;

@Injectable()
export class AttendanceDayFieldsImportHandler implements ImportHandler<ImportRow>, OnModuleInit {
  readonly type = "attendance-day-fields";
  readonly title = "Import thông số công theo ngày";
  readonly permissionKeys = WORKDAY_IMPORT_PERMISSIONS;
  readonly columns = [];
  readonly mappingFields = DAY_FIELDS;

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

  async validate(rows: SheetRow[], context: TransferContext): Promise<RowValidation<ImportRow>[]> {
    const maps = await findPeople(this.prisma, this.scopes, context, rows.map((row) => textCell(row.values.code) ?? ""));
    const dates = rows.map((row) => parseDayDate(row.values.date ?? null));
    const locked = await this.periods.lockedMonths(dates.filter((date): date is string => Boolean(date)).map((date) => date.slice(0, 7)));
    const seen = new Set<string>();
    return rows.map((row, index) => {
      const errors: Array<{ column?: string; message: string }> = [];
      const code = textCell(row.values.code);
      const person = code ? resolvePerson(maps, code) : null;
      if (!person) errors.push({ column: "code", message: "Mã nhân sự/Mã chấm công không tồn tại hoặc ngoài phạm vi được sửa." });
      const date = dates[index];
      if (!date) errors.push({ column: "date", message: "Ngày phải có dạng Ngày/tháng/năm, ví dụ 20/01/2026." });
      else if (locked.has(date.slice(0, 7))) errors.push({ column: "date", message: `Kỳ công ${Number(date.slice(5, 7))}/${date.slice(0, 4)} đã chốt.` });
      if (person && date) {
        if (seen.has(`${person.id}:${date}`)) errors.push({ column: "date", message: "Nhân sự này đã có dòng khác cho cùng ngày trong file." });
        seen.add(`${person.id}:${date}`);
      }

      const figures: Figures = {};
      const read = (key: string, label: string, max: number, decimals: number) => {
        const parsed = parseNumberCell(row.values[key] ?? null, max, decimals);
        if (typeof parsed === "string") errors.push({ column: key, message: `${label} ${parsed}.` });
        return typeof parsed === "number" ? parsed : undefined;
      };
      // Hours and minutes are the same figure in two units, as on the timesheet; only one per row.
      const pair = (hourKey: string, minuteKey: string, label: string) => {
        const hours = read(hourKey, `Giờ ${label}`, 24, 2);
        const minutes = read(minuteKey, `Phút ${label}`, MAX_MINUTES, 0);
        if (hours !== undefined && minutes !== undefined) {
          errors.push({ column: minuteKey, message: `Dòng này có cả giờ và phút ${label}, chỉ điền một trong hai.` });
          return undefined;
        }
        return hours !== undefined ? Math.round(hours * 60) : minutes;
      };
      figures.lateMinutes = read("lateMinutes", "Số phút đi muộn", MAX_MINUTES, 0);
      figures.earlyMinutes = read("earlyMinutes", "Số phút về sớm", MAX_MINUTES, 0);
      figures.workUnits = read("workUnits", "Công làm việc trong ngày", 3, 2);
      figures.workedMinutes = pair("workedHours", "workedMinutes", "làm việc thực tính");
      figures.overtimeMinutes = pair("overtimeHours", "overtimeMinutes", "làm thêm trong ngày");

      const given = Object.values(figures).filter((value) => value !== undefined).length;
      if (!errors.length && !given) errors.push({ message: "Dòng chưa có thông số công nào." });
      return errors.length || !person || !date ? { row: row.row, errors } : { row: row.row, data: { employeeId: person.id, date, ...figures } };
    });
  }

  async commit(rows: Array<{ row: number; data: ImportRow }>, context: TransferContext) {
    const actor = context.employeeId ?? context.accountId;
    const months = [...new Set(rows.map(({ data }) => data.date.slice(0, 7)))];
    await this.periods.assertOpen(rows.map(({ data }) => data.date));
    await this.prisma.$transaction(async (tx) => {
      await assertTemplateImportWritable(tx,context);
      const byEmployee = new Map<string, ImportRow[]>();
      for (const { data } of rows) byEmployee.set(data.employeeId, [...(byEmployee.get(data.employeeId) ?? []), data]);
      for (const [employeeId, days] of byEmployee) {
        const workDates = days.map((day) => new Date(`${day.date}T00:00:00.000Z`));
        const [active, calculated] = await Promise.all([
          tx.attendanceAdjustment.findMany({ where: { employeeId, workDate: { in: workDates }, revokedAt: null, type: AttendanceAdjustmentType.manual }, orderBy: { createdAt: "asc" } }),
          tx.attendanceDay.findMany({ where: { employeeId, workDate: { in: workDates } }, select: { workDate: true, status: true, workUnits: true, workedMinutes: true, lateMinutes: true, earlyMinutes: true, overtimeMinutes: true, checkIn: true, checkOut: true } })
        ]);
        const before = new Map(calculated.map((day) => [day.workDate.toISOString().slice(0, 10), day]));
        if (active.length) await tx.attendanceAdjustment.updateMany({ where: { id: { in: active.map((item) => item.id) } }, data: { revokedAt: new Date(), revokedById: actor } });
        await tx.attendanceAdjustment.createMany({
          data: days.map((day) => {
            // The latest of HR's changes of the day: whatever this file does not give stays.
            const kept = active.filter((item) => item.workDate.toISOString().slice(0, 10) === day.date).at(-1);
            const current = before.get(day.date);
            return {
              employeeId,
              workDate: new Date(`${day.date}T00:00:00.000Z`),
              type: AttendanceAdjustmentType.manual,
              punchesSet: kept?.punchesSet ?? false,
              checkIn: kept?.punchesSet ? kept.checkIn : null,
              checkOut: kept?.punchesSet ? kept.checkOut : null,
              status: kept?.status ?? null,
              workUnits: day.workUnits ?? kept?.workUnits ?? null,
              workedMinutes: day.workedMinutes ?? kept?.workedMinutes ?? null,
              lateMinutes: day.lateMinutes ?? kept?.lateMinutes ?? null,
              earlyMinutes: day.earlyMinutes ?? kept?.earlyMinutes ?? null,
              overtimeMinutes: day.overtimeMinutes ?? kept?.overtimeMinutes ?? null,
              reason: DAY_FIELDS_IMPORT_REASON,
              before: current ? (JSON.parse(JSON.stringify(current)) as Prisma.InputJsonValue) : Prisma.JsonNull,
              createdById: actor
            };
          })
        });
      }
      for (const month of months) {
        const monthRows = rows.filter(({ data }) => data.date.slice(0, 7) === month);
        await tx.auditLog.create({ data: {
          actorId: context.employeeId ?? undefined,
          actorAccountId: context.accountId,
          action: "attendance.import_day_fields",
          entityType: "AttendancePeriod",
          entityId: month,
          afterValue: {
            days: monthRows.length,
            employeeIds: [...new Set(monthRows.map(({ data }) => data.employeeId))],
            fields: [...new Set(monthRows.flatMap(({ data }) => Object.entries(data).filter(([key, value]) => value !== undefined && key !== "employeeId" && key !== "date").map(([key]) => key)))]
          }
        } });
      }
    }, { timeout: 60_000 });
    for (const month of months) {
      const monthRows = rows.filter(({ data }) => data.date.slice(0, 7) === month);
      const { from, to } = monthBounds(month);
      await this.calculation.recalculate({ ...attendanceImportRange(context,from,to), employeeIds: [...new Set(monthRows.map(({ data }) => data.employeeId))], source: "manual" });
    }
    return { days: rows.length, people: new Set(rows.map(({ data }) => data.employeeId)).size };
  }
}
