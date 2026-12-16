import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type {
  ImportHandler,
  ExportHandler,
  SheetColumn,
  SheetRow,
  TransferContext,
  RowValidation,
} from "../../common/import-export/import-export.types";
import { dateCell, textCell } from "../../common/import-export/spreadsheet";
import { PrismaService } from "../../common/prisma/prisma.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { parseCalendarDate } from "../shifts/assignment-date";
import { LeaveReportService } from "./leave-report.service";
import {
  BALANCE_VIEW_PERMISSIONS,
  LEAVE_MANAGE_PERMISSION,
} from "./leave-balances.service";
import type { Category } from "./leave-report-math";
import type {
  LeaveManualRowDto,
  LeaveReportQueryDto,
} from "./leave-report.dto";
import { parseReportFilter } from "./leave-report-filter";
export const INPUT: SheetColumn[] = [
  { key: "code", header: "Mã nhân sự", required: true },
  { key: "date", header: "Ngày", required: true },
  { key: "carryover", header: "Số phép lũy kế được hưởng" },
  { key: "annual", header: "Số phép năm được hưởng" },
  { key: "seniority", header: "Số phép thâm niên được hưởng" },
  { key: "used", header: "Tổng số phép đã sử dụng" },
  { key: "advance", header: "Số phép ứng trong tháng được hưởng" },
];
type ImportRow = {
  employeeId: string;
  date: string;
  entries: LeaveManualRowDto[];
};
@Injectable()
export class LeaveReportImportHandler
  implements ImportHandler<ImportRow>, OnModuleInit
{
  readonly type = "leave-report";
  readonly title = "Bảng tổng hợp phép";
  readonly permissionKeys = [LEAVE_MANAGE_PERMISSION];
  readonly columns = INPUT;
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly reports: LeaveReportService,
    private readonly registry: ImportExportRegistry,
  ) {}
  onModuleInit() {
    this.registry.registerImport(this);
  }
  async validate(
    rows: SheetRow[],
    context: TransferContext,
  ): Promise<RowValidation<ImportRow>[]> {
    const codes = [...new Set(rows.map((r) => textCell(r.values.code) ?? ""))];
    const people = await this.prisma.employee.findMany({
      where: {
        AND: [
          this.scopes.employeeWhere(context.scope),
          { code: { in: codes } },
        ],
      },
      select: { id: true, code: true },
    });
    const byCode = new Map(people.map((p) => [p.code, p.id]));
    const seen = new Set<string>();
    return rows.map((r) => {
      const errors: { column?: string; message: string }[] = [];
      const employeeId = byCode.get(textCell(r.values.code) ?? "");
      if (!employeeId)
        errors.push({
          column: "code",
          message: "Mã nhân sự không tồn tại hoặc ngoài phạm vi.",
        });
      const parsed = dateCell(r.values.date ?? null);
      const day =
        parsed instanceof Date ? parsed.toISOString().slice(0, 10) : "";
      try {
        parseCalendarDate(day);
        if (Number(day.slice(0, 4)) < 2000 || Number(day.slice(0, 4)) > 2100)
          throw new Error();
      } catch {
        errors.push({ column: "date", message: "Ngày không hợp lệ." });
      }
      const entries: LeaveManualRowDto[] = [];
      for (const column of INPUT.slice(2)) {
        const value = r.values[column.key];
        if (value === null || value === undefined || value === "") continue;
        const amount =
          typeof value === "number"
            ? value
            : Number(String(value).replace(",", "."));
        if (
          !Number.isFinite(amount) ||
          Math.abs(amount) > 365 ||
          Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001
        )
          errors.push({
            column: column.key,
            message:
              "Số phép phải trong khoảng -365 đến365, tối đa2số thập phân.",
          });
        const key = `${employeeId}:${day}:${column.key}`;
        if (seen.has(key))
          errors.push({
            column: column.key,
            message: "Trùng nhân sự/ngày/loại phép trong file.",
          });
        seen.add(key);
        entries.push({
          date: day,
          category: column.key as Category,
          amount,
          note: "Import bảng tổng hợp phép",
        });
      }
      if (!entries.length)
        errors.push({ message: "Chọn ít nhất một cột số phép." });
      return errors.length
        ? { row: r.row, errors }
        : { row: r.row, data: { employeeId: employeeId!, date: day, entries } };
    });
  }
  async commit(
    rows: { row: number; data: ImportRow }[],
    context: TransferContext,
  ) {
    const ids = [...new Set(rows.map((r) => r.data.employeeId))].sort();
    const allowed = await this.prisma.employee.count({
      where: {
        AND: [this.scopes.employeeWhere(context.scope), { id: { in: ids } }],
      },
    });
    if (allowed !== ids.length)
      throw new BadRequestException(
        "Phạm vi nhân sự đã thay đổi. Kiểm tra lại file.",
      );
    let updated = 0;
    await this.prisma.$transaction(
      async (tx) => {
        for (const id of ids) {
          const entries = rows
            .filter((r) => r.data.employeeId === id)
            .flatMap((r) => r.data.entries);
          for (const year of [
            ...new Set(entries.map((r) => Number(r.date.slice(0, 4)))),
          ].sort()) {
            await this.reports.saveWithin(
              tx,
              id,
              {
                year,
                revision: "",
                rows: entries.filter((r) => r.date.startsWith(`${year}-`)),
              },
              context.employeeId,
              context.accountId,
              true,
            );
          }
          updated++;
        }
      },
      { timeout: 60000 },
    );
    return { updated };
  }
}
const GROUPS = [
  ["total", "Tổng phép"],
  ["carryover", "Phép lũy kế"],
  ["seniority", "Phép thâm niên"],
  ["annual", "Phép năm"],
] as const;
@Injectable()
export class LeaveReportExportHandler
  implements ExportHandler<LeaveReportQueryDto>, OnModuleInit
{
  readonly type = "leave-report";
  readonly title = "Bảng tổng hợp phép";
  readonly permissionKeys = BALANCE_VIEW_PERMISSIONS;
  readonly columns: SheetColumn[] = [
    { key: "code", header: "Mã", width:24 },
    { key: "name", header: "Họ tên", width:32 },
    { key: "position", header: "Vị trí", width:32 },
    { key: "department", header: "Phòng ban", width:34 },
    { key: "remaining", header: "Tổng tồn" },
    ...GROUPS.flatMap(([g]) => [
      ...["total", "used", "expired", "closing"].map((key, i) => ({
        key: `${g}_${key}`,
        header: ["Tổng", "Sử dụng", "Hết hạn", "Tồn cuối"][i],
      })),
      ...(g==="total" ? [{ key:"advance",header:"Phép ứng" }] : []),
    ]),
  ];
  constructor(
    private readonly registry: ImportExportRegistry,
    private readonly reports: LeaveReportService,
  ) {}
  onModuleInit() {
    this.registry.registerExport(this);
  }
  parseParams(input: unknown): LeaveReportQueryDto {
    const p = (input ?? {}) as Record<string, unknown>;
    const year = Number(p.year);
    const month = p.month ? Number(p.month) : undefined;
    if (
      !Number.isInteger(year) ||
      year < 2000 ||
      year > 2100 ||
      (month !== undefined &&
        (!Number.isInteger(month) || month < 1 || month > 12)) ||
      (p.q !== undefined && (typeof p.q !== "string" || p.q.length > 200)) ||
      (p.filter !== undefined && typeof p.filter !== "string") ||
      (p.order !== undefined && !["asc", "desc"].includes(String(p.order)))
    )
      throw new BadRequestException("Tham số xuất phép không hợp lệ.");
    parseReportFilter(p.filter as string | undefined);
    return {
      year,
      month,
      q: p.q as string | undefined,
      filter: p.filter as string | undefined,
      sort: typeof p.sort === "string" ? p.sort : undefined,
      order: p.order as "asc" | "desc" | undefined,
    };
  }
  async rows(params: LeaveReportQueryDto, context: TransferContext) {
    // Round each displayed metric independently. Keep balances and staff details at full precision.
    const display = (n: number) => Math.sign(n) * Math.round(Math.abs(n) * 10) / 10;
    return (await this.reports.load(params, context.scope)).map((r) => ({
      code: r.employee.code,
      name: r.employee.fullName,
      position: r.employee.position?.name ?? "",
      department: r.employee.department.name,
      remaining: display(r.remaining),
      advance: display(r.advance),
      ...Object.fromEntries(
        GROUPS.flatMap(([g]) =>
          Object.entries(r[g]).map(([key, value]) => [`${g}_${key}`, display(value)]),
        ),
      ),
    }));
  }
  async sheets(p: LeaveReportQueryDto, context: TransferContext) {
    const rows: Record<string, string | number>[] = await this.rows(p, context);
    const columns = this.columns.map(column => {
      const group = GROUPS.find(([key]) => column.key === key + "_total");
      const length = rows.reduce((max, row) => Math.max(max, String(row[column.key] ?? "").length),
        Math.max(column.header.length, group?.[1].length ?? 0));
      return { ...column, width: Math.min(255, (length * 12) / 10) };
    });
    const headerGroups = GROUPS.map(([key, title]) => {
      const first = columns.findIndex(col => col.key === key + "_total") + 1;
      return {title,first,last:first+3};
    });
    return [{ title: "Sheet1", layout: "leave-report" as const, columns, headerGroups, rows }];
  }
  fileName(p: LeaveReportQueryDto) {
    return `Furlough-List-[${p.month ? `${String(p.month).padStart(2, "0")}-` : ""}${p.year}].xlsx`;
  }
}
