import {assertTemplateImportWritable} from "./attendance-template-import-lock";
import {attendanceImportRange} from "./attendance-template-import-range";
import { Injectable, OnModuleInit } from "@nestjs/common";
import { AttendanceAdjustmentType, Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { CellValue, ImportHandler, RowValidation, SheetColumn, SheetRow, TransferContext } from "../../common/import-export/import-export.types";
import { textCell } from "../../common/import-export/spreadsheet";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { AttendancePeriodService, monthBounds } from "./attendance-period.service";
import { findPeople, resolvePerson } from "./attendance-punch-import.handler";
import { parseImportMonth, WORKDAY_IMPORT_PERMISSIONS } from "./attendance-workday-import.handler";

// AT-40 "Import số giờ làm thêm thực tế trong ngày" (1Office Chấm công → Import): one row per person
// and month, one column per day with the hours of overtime actually worked. A number sets the day's
// overtime, x sets it to none, an empty cell leaves the day alone. Written as an HR manual change.

export const OVERTIME_IMPORT_REASON = "Import số giờ làm thêm";
const MAX_HOURS = 24;

const COLUMNS: SheetColumn[] = [
  { key: "stt", header: "STT", width: 6 },
  { key: "code", header: "Mã nhân sự/Mã chấm công", required: true, aliases: ["Mã nhân sự", "Mã chấm công", "Mã NV"], example: "NV001", width: 18 },
  { key: "fullName", header: "Họ và tên", aliases: ["Họ tên"], width: 24 },
  { key: "department", header: "Phòng ban", width: 22 },
  { key: "month", header: "Tháng", required: true, aliases: ["Tháng (MM/YYYY)"], example: "12/2026", width: 10 },
  ...Array.from({ length: 31 }, (_, index): SheetColumn => ({
    key: `d${index + 1}`,
    header: String(index + 1),
    aliases: [String(index + 1).padStart(2, "0"), `Ngày ${index + 1}`],
    width: 6,
    ...(index === 0 ? { example: "2" } : index === 1 ? { example: "1.5" } : index === 2 ? { example: "x" } : {})
  }))
];

// One day cell: undefined when empty, the minutes, or an error text.
export function parseOvertimeCell(value: CellValue): number | string | undefined {
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim().replace(",", ".");
  if (!text) return undefined;
  if (text.toLowerCase() === "x") return 0;
  const hours = Number(text);
  if (!Number.isFinite(hours) || hours < 0 || hours > MAX_HOURS) return `phải là số giờ từ 0 đến ${MAX_HOURS} hoặc x`;
  if (Math.round(hours * 100) !== hours * 100) return "tối đa 2 chữ số thập phân";
  return Math.round(hours * 60);
}

type ImportRow = { employeeId: string; month: string; days: Array<{ date: string; minutes: number }> };

@Injectable()
export class AttendanceOvertimeImportHandler implements ImportHandler<ImportRow>, OnModuleInit {
  readonly type = "attendance-overtime-hours";
  readonly title = "Import số giờ làm thêm thực tế trong ngày";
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
      const days: ImportRow["days"] = [];
      const lastDay = month ? Number(monthBounds(month).to.slice(8)) : 31;
      for (let day = 1; day <= 31; day += 1) {
        const parsed = parseOvertimeCell(row.values[`d${day}`] ?? null);
        if (parsed === undefined) continue;
        if (typeof parsed === "string") errors.push({ column: `d${day}`, message: `Ngày ${day}: ${parsed}.` });
        else if (day > lastDay) errors.push({ column: `d${day}`, message: `Tháng này không có ngày ${day}.` });
        else if (month) days.push({ date: `${month}-${String(day).padStart(2, "0")}`, minutes: parsed });
      }
      if (!errors.length && !days.length) errors.push({ message: "Dòng chưa có số giờ làm thêm nào." });
      return errors.length || !person || !month ? { row: row.row, errors } : { row: row.row, data: { employeeId: person.id, month, days } };
    });
  }

  async commit(rows: Array<{ row: number; data: ImportRow }>, context: TransferContext) {
    const actor = context.employeeId ?? context.accountId;
    const months = [...new Set(rows.map(({ data }) => data.month))];
    await this.periods.assertOpen(months.map((month) => `${month}-01`));
    let days = 0;
    await this.prisma.$transaction(async (tx) => {
      await assertTemplateImportWritable(tx,context);
      for (const { data } of rows) {
        const dates = data.days.map((day) => new Date(`${day.date}T00:00:00.000Z`));
        const [active, calculated] = await Promise.all([
          tx.attendanceAdjustment.findMany({ where: { employeeId: data.employeeId, workDate: { in: dates }, revokedAt: null, type: AttendanceAdjustmentType.manual }, orderBy: { createdAt: "asc" } }),
          tx.attendanceDay.findMany({ where: { employeeId: data.employeeId, workDate: { in: dates } }, select: { workDate: true, status: true, workUnits: true, overtimeMinutes: true, checkIn: true, checkOut: true } })
        ]);
        const before = new Map(calculated.map((day) => [day.workDate.toISOString().slice(0, 10), day]));
        if (active.length) await tx.attendanceAdjustment.updateMany({ where: { id: { in: active.map((item) => item.id) } }, data: { revokedAt: new Date(), revokedById: actor } });
        await tx.attendanceAdjustment.createMany({
          data: data.days.map((day) => {
            // The latest of HR's changes of the day: its punches, units and status stay.
            const kept = active.filter((item) => item.workDate.toISOString().slice(0, 10) === day.date).at(-1);
            const current = before.get(day.date);
            return {
              employeeId: data.employeeId,
              workDate: new Date(`${day.date}T00:00:00.000Z`),
              type: AttendanceAdjustmentType.manual,
              punchesSet: kept?.punchesSet ?? false,
              checkIn: kept?.punchesSet ? kept.checkIn : null,
              checkOut: kept?.punchesSet ? kept.checkOut : null,
              workUnits: kept?.workUnits ?? null,
              status: kept?.status ?? null,
              overtimeMinutes: day.minutes,
              workedMinutes: kept?.workedMinutes ?? null,
              lateMinutes: kept?.lateMinutes ?? null,
              earlyMinutes: kept?.earlyMinutes ?? null,
              reason: OVERTIME_IMPORT_REASON,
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
          action: "attendance.import_overtime",
          entityType: "AttendancePeriod",
          entityId: month,
          afterValue: { people: people.length, days: people.reduce((sum, { data }) => sum + data.days.length, 0), employeeIds: people.map(({ data }) => data.employeeId) }
        } });
      }
    }, { timeout: 60_000 });
    for (const month of months) {
      const { from, to } = monthBounds(month);
      await this.calculation.recalculate({ ...attendanceImportRange(context,from,to), employeeIds: [...new Set(rows.filter(({ data }) => data.month === month).map(({ data }) => data.employeeId))], source: "manual" });
    }
    return { people: rows.length, days };
  }
}
