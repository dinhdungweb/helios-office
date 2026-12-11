import {assertTemplateImportWritable} from "./attendance-template-import-lock";
import {attendanceImportRange} from "./attendance-template-import-range";
import { Injectable, OnModuleInit } from "@nestjs/common";
import { AttendanceAdjustmentType, AttendanceDayStatus, Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { CellValue, ImportHandler, RowValidation, SheetColumn, SheetRow, TransferContext } from "../../common/import-export/import-export.types";
import { textCell } from "../../common/import-export/spreadsheet";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { AttendancePeriodService, monthBounds } from "./attendance-period.service";

// AT-40 "Import công ngày" (1Office Chấm công → Import): one row per person and month, one column
// per day. A number sets the day's work units, "x" marks an unexcused absence, an empty cell leaves
// the day as calculated. Each value is an HR manual change (AT-15), so it shows as "HR đã sửa tay",
// replaces HR's earlier change of that day and can be undone with "Bỏ sửa tay".

export const WORKDAY_IMPORT_PERMISSIONS = ["permission.attendance.manage"];
export const WORKDAY_IMPORT_REASON = "Import công ngày";
const MAX_UNITS = 3;

const DAY_COLUMNS: SheetColumn[] = Array.from({ length: 31 }, (_, index) => ({
  key: `d${index + 1}`,
  header: String(index + 1),
  aliases: [String(index + 1).padStart(2, "0"), `Ngày ${index + 1}`],
  width: 6,
  ...(index === 0 ? { example: "1" } : index === 1 ? { example: "0.5" } : index === 2 ? { example: "x" } : {})
}));

const COLUMNS: SheetColumn[] = [
  { key: "stt", header: "STT", width: 6 },
  { key: "code", header: "Mã nhân sự", required: true, aliases: ["Mã NV", "Mã nhân viên"], example: "NV001" },
  { key: "fullName", header: "Họ và tên", aliases: ["Họ tên"], width: 24 },
  { key: "department", header: "Phòng ban", width: 22 },
  { key: "month", header: "Tháng", required: true, aliases: ["Tháng (MM/YYYY)"], example: "12/2026", width: 10 },
  ...DAY_COLUMNS
];

export type WorkdayValue = { date: string; units: number; absent: boolean };
type ImportRow = { employeeId: string; month: string; days: WorkdayValue[] };

// "12/2026", "2026-12", or a date cell; null when it cannot be read.
export function parseImportMonth(value: CellValue): string | null {
  if (value instanceof Date) return value.toISOString().slice(0, 7);
  const text = textCell(value);
  if (!text) return null;
  const vn = /^(\d{1,2})[/-](\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{1,2})$/.exec(text);
  const [year, month] = vn ? [vn[2], vn[1]] : iso ? [iso[1], iso[2]] : [];
  if (!year || Number(month) < 1 || Number(month) > 12) return null;
  return `${year}-${String(Number(month)).padStart(2, "0")}`;
}

// One day cell: undefined when empty, an error text when unreadable.
export function parseWorkdayCell(value: CellValue): { units: number; absent: boolean } | string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim().replace(",", ".");
  if (!text) return undefined;
  if (text.toLowerCase() === "x") return { units: 0, absent: true };
  const units = Number(text);
  if (!Number.isFinite(units) || units < 0 || units > MAX_UNITS) return `phải là số công từ 0 đến ${MAX_UNITS} hoặc x`;
  if (Math.round(units * 100) !== units * 100) return "tối đa 2 chữ số thập phân";
  return { units, absent: false };
}

@Injectable()
export class AttendanceWorkdayImportHandler implements ImportHandler<ImportRow>, OnModuleInit {
  readonly type = "attendance-workdays";
  readonly title = "Import công ngày";
  readonly permissionKeys = WORKDAY_IMPORT_PERMISSIONS;
  readonly columns = COLUMNS;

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
    const codes = [...new Set(rows.map((row) => textCell(row.values.code)).filter((code): code is string => Boolean(code)))];
    const people = codes.length
      ? await this.prisma.employee.findMany({ where: { AND: [this.scopes.employeeWhere(context.scope), { code: { in: codes } }] }, select: { id: true, code: true } })
      : [];
    const byCode = new Map(people.map((person) => [person.code, person.id]));
    const months = rows.map((row) => parseImportMonth(row.values.month)).filter((month): month is string => Boolean(month));
    const locked = await this.periods.lockedMonths(months);
    const seen = new Set<string>();

    return rows.map((row) => {
      const errors: Array<{ column?: string; message: string }> = [];
      const code = textCell(row.values.code);
      const employeeId = code ? byCode.get(code) : undefined;
      if (!employeeId) errors.push({ column: "code", message: "Mã nhân sự không tồn tại hoặc ngoài phạm vi được sửa." });
      const month = parseImportMonth(row.values.month);
      if (!month) errors.push({ column: "month", message: "Tháng phải có dạng MM/YYYY." });
      else if (locked.has(month)) errors.push({ column: "month", message: `Kỳ công ${Number(month.slice(5))}/${month.slice(0, 4)} đã chốt.` });
      if (employeeId && month) {
        if (seen.has(`${employeeId}:${month}`)) errors.push({ column: "code", message: "Nhân sự này đã có dòng khác cho cùng tháng trong file." });
        seen.add(`${employeeId}:${month}`);
      }

      const days: WorkdayValue[] = [];
      const lastDay = month ? Number(monthBounds(month).to.slice(8)) : 31;
      for (let day = 1; day <= 31; day += 1) {
        const parsed = parseWorkdayCell(row.values[`d${day}`] ?? null);
        if (parsed === undefined) continue;
        if (typeof parsed === "string") errors.push({ column: `d${day}`, message: `Ngày ${day}: ${parsed}.` });
        else if (day > lastDay) errors.push({ column: `d${day}`, message: `Tháng này không có ngày ${day}.` });
        else if (month) days.push({ date: `${month}-${String(day).padStart(2, "0")}`, ...parsed });
      }
      if (!errors.length && !days.length) errors.push({ message: "Dòng chưa có công ngày nào." });
      return errors.length || !employeeId || !month ? { row: row.row, errors } : { row: row.row, data: { employeeId, month, days } };
    });
  }

  async commit(rows: Array<{ row: number; data: ImportRow }>, context: TransferContext) {
    const actor = context.employeeId ?? context.accountId;
    const months = [...new Set(rows.map(({ data }) => data.month))];
    // A month locked since the file was checked is refused as a whole.
    await this.periods.assertOpen(months.map((month) => `${month}-01`));

    let days = 0;
    await this.prisma.$transaction(async (tx) => {
      await assertTemplateImportWritable(tx,context);
      for (const { data } of rows) {
        const dates = data.days.map((day) => new Date(`${day.date}T00:00:00.000Z`));
        const [active, calculated] = await Promise.all([
          tx.attendanceAdjustment.findMany({ where: { employeeId: data.employeeId, workDate: { in: dates }, revokedAt: null, type: AttendanceAdjustmentType.manual } }),
          tx.attendanceDay.findMany({ where: { employeeId: data.employeeId, workDate: { in: dates } }, select: { workDate: true, status: true, workUnits: true, checkIn: true, checkOut: true } })
        ]);
        const before = new Map(calculated.map((day) => [day.workDate.toISOString().slice(0, 10), day]));
        if (active.length) await tx.attendanceAdjustment.updateMany({ where: { id: { in: active.map((item) => item.id) } }, data: { revokedAt: new Date(), revokedById: actor } });
        await tx.attendanceAdjustment.createMany({
          data: data.days.map((day) => {
            const kept = active.find((item) => item.workDate.toISOString().slice(0, 10) === day.date);
            const current = before.get(day.date);
            return {
              employeeId: data.employeeId,
              workDate: new Date(`${day.date}T00:00:00.000Z`),
              type: AttendanceAdjustmentType.manual,
              // HR's own punch changes of the day stay; only the units and status come from the file.
              punchesSet: kept?.punchesSet ?? false,
              checkIn: kept?.punchesSet ? kept.checkIn : null,
              checkOut: kept?.punchesSet ? kept.checkOut : null,
              workUnits: new Prisma.Decimal(day.units),
              status: importedStatus(day, kept?.status ?? null),
              overtimeMinutes: kept?.overtimeMinutes ?? null,
              workedMinutes: kept?.workedMinutes ?? null,
              lateMinutes: kept?.lateMinutes ?? null,
              earlyMinutes: kept?.earlyMinutes ?? null,
              reason: WORKDAY_IMPORT_REASON,
              before: current ? (JSON.parse(JSON.stringify(current)) as Prisma.InputJsonValue) : Prisma.JsonNull,
              createdById: actor
            };
          })
        });
        days += data.days.length;
      }
      for (const month of months) {
        const people = rows.filter(({ data }) => data.month === month);
        await tx.auditLog.create({ data: {
          actorId: context.employeeId ?? undefined,
          actorAccountId: context.accountId,
          action: "attendance.import_workdays",
          entityType: "AttendancePeriod",
          entityId: month,
          afterValue: { people: people.length, days: people.reduce((sum, { data }) => sum + data.days.length, 0), employeeIds: people.map(({ data }) => data.employeeId) }
        } });
      }
    }, { timeout: 60_000 });

    for (const month of months) {
      const { from, to } = monthBounds(month);
      const employeeIds = [...new Set(rows.filter(({ data }) => data.month === month).map(({ data }) => data.employeeId))];
      await this.calculation.recalculate({ ...attendanceImportRange(context,from,to), employeeIds, source: "manual" });
    }
    return { people: rows.length, days };
  }
}

// The board shows "x" for any absent day, so a worked figure must not keep an absent status: a
// number above 0 counts as a normal day unless HR already picked a non-absent status by hand.
export function importedStatus(day: { units: number; absent: boolean }, kept: AttendanceDayStatus | null): AttendanceDayStatus | null {
  if (day.absent) return AttendanceDayStatus.absent;
  if (day.units > 0) return kept && kept !== AttendanceDayStatus.absent ? kept : AttendanceDayStatus.on_time;
  return kept;
}
