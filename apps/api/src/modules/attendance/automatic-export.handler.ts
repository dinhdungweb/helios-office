import { attendanceListColumns } from "../../common/import-export/spreadsheet";
import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { ExportHandler, TransferContext } from "../../common/import-export/import-export.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AutomaticAttendanceQueryDto } from "./automatic-attendance.dto";
import { ATTENDANCE_READ_PERMISSIONS } from "./automatic-attendance.permissions";
import { automaticListArgs } from "./automatic-attendance.service";

const fields = [
  { key: "employeeId", header: "Nhân sự", width: 10.4 },
  { key: "startDate", header: "Bắt đầu", width: 14 },
  { key: "endDate", header: "Kết thúc", width: 14 },
  { key: "code", header: "Mã NV", width: 26 },
  { key: "fullName", header: "Họ và tên", width: 33.2 },
  { key: "department", header: "Phòng ban", width: 51.2 },
  { key: "position", header: "Vị trí", width: 42.8 },
  { key: "jobTitle", header: "Chức danh", width: 38 },
];
type Params = { query: AutomaticAttendanceQueryDto; fields: string[]; ids?: string[] };
const date = (d: Date | null) => d ? d.toISOString().slice(0, 10).split("-").reverse().join("/") : null;

function selection(raw: unknown, max: number) {
  let items = raw;
  if (typeof raw === "string") {
    try { items = JSON.parse(raw); } catch { throw new BadRequestException("Lựa chọn không hợp lệ."); }
  }
  if (!Array.isArray(items) || !items.length || items.length > max || new Set(items).size !== items.length ||
      items.some(x => typeof x !== "string" || !x.trim() || x.length > 160)) {
    throw new BadRequestException("Lựa chọn không hợp lệ.");
  }
  return items as string[];
}

@Injectable()
export class AutomaticExportHandler implements ExportHandler<Params>, OnModuleInit {
  readonly type = "automatic-attendance";
  readonly title = "Tự động chấm công";
  readonly permissionKeys = ATTENDANCE_READ_PERMISSIONS;
  readonly columns = fields;

  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly registry: ImportExportRegistry) {}
  onModuleInit() { this.registry.registerExport(this); }

  parseParams(raw: Record<string, unknown>): Params {
    const { fields: selected, ids, ...filters } = raw;
    const keys = selected === undefined ? fields.map(f => f.key) : selection(selected, fields.length);
    const query = plainToInstance(AutomaticAttendanceQueryDto, filters);
    if (validateSync(query, { whitelist: true, forbidNonWhitelisted: true }).length ||
        keys.some(k => !fields.some(f => f.key === k))) throw new BadRequestException("Trường xuất hoặc bộ lọc không hợp lệ.");
    return { query, fields: keys, ...(ids === undefined ? {} : { ids: selection(ids, 200) }) };
  }

  async rows(params: Params, context: TransferContext) {
    const { where, orderBy } = await automaticListArgs(this.prisma, this.scopes.employeeWhere(context.scope), params.query);
    const rows = await this.prisma.automaticAttendanceRule.findMany({
      where: params.ids ? { AND: [where, { id: { in: params.ids } }] } : where,
      orderBy,
      select: { employeeId: true, startDate: true, endDate: true, employee: { select: {
        code: true, fullName: true, department: { select: { name: true } },
        position: { select: { name: true } }, jobTitle: { select: { name: true } },
      } } },
    });
    return rows.map(({ employeeId, employee, startDate, endDate }) => {
      const values: Record<string, string | null> = {
        employeeId, startDate: date(startDate), endDate: date(endDate), code: employee.code,
        fullName: employee.fullName, department: employee.department.name,
        position: employee.position?.name ?? null, jobTitle: employee.jobTitle?.name ?? null,
      };
      return Object.fromEntries(params.fields.map(key => [key, values[key]]));
    });
  }

  async sheets(params: Params, context: TransferContext) {
    const rows = await this.rows(params, context);
    const columns = attendanceListColumns(params.fields.map(key => fields.find(f => f.key === key)!), rows);
    return [{ title: "Sheet1", layout: "attendance-list" as const, columns, rows }];
  }
  fileName() { return "tu-dong-cham-cong.xlsx"; }
}
