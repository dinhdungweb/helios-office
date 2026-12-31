import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { CellValue, ExportHandler } from "../../common/import-export/import-export.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { DEPARTMENT_ORDER } from "./department-structure.service";
import { PERMISSION_STRUCTURES } from "./department-import";

// The rows ticked and the columns picked in "Chọn trường", shared by the exports of the Phòng ban page.
export function exportSelection(params: unknown, columns: { key: string }[]) {
  const input = (params ?? {}) as Record<string, unknown>;
  const list = (value: unknown, max: number) => {
    if (value === undefined || value === "") return undefined;
    if (typeof value !== "string" || value.length > 100_000) throw new BadRequestException("Điều kiện export không hợp lệ.");
    const items = [...new Set(value.split(","))];
    if (items.length > max || items.some((item) => !item)) throw new BadRequestException("Điều kiện export không hợp lệ.");
    return items;
  };
  const fields = list(input.fields, columns.length);
  if (fields?.some((field) => !columns.some(({ key }) => key === field))) throw new BadRequestException("Trường export không hợp lệ.");
  return { ids: list(input.ids, 2000), fields };
}
export const pickedColumns = <T extends { key: string }>(columns: T[], fields?: string[]) =>
  fields ? fields.map((field) => columns.find(({ key }) => key === field)!) : columns;

type Params = { status: "active" | "archived"; ids?: string[]; fields?: string[] };

const named = { select: { name: true } } as const;

// HR-09: Export of the Phòng ban page. Labels follow 1Office Trial's "Chọn trường".
@Injectable()
export class DepartmentExportHandler implements ExportHandler<Params>, OnModuleInit {
  readonly type = "departments";
  readonly title = "Phòng ban, chi nhánh";
  // Same keys as DepartmentsController; departments are a company-wide catalog.
  readonly permissionKeys = ["employees.department.manage", "system.accounts.manage"];
  readonly columns = [
    { key: "code", header: "Mã", width: 16 },
    { key: "name", header: "Tiêu đề", width: 36 },
    { key: "management", header: "Đơn vị quản lý", width: 16 },
    { key: "createdAt", header: "Ngày tạo", width: 14 },
    { key: "parent", header: "Phòng ban cha", width: 36 },
    { key: "businessUnit", header: "Khối nghiệp vụ", width: 22 },
    { key: "departmentType", header: "Loại phòng ban", width: 22 },
    { key: "description", header: "Mô tả", width: 40 },
    { key: "structure", header: "Cấu trúc quyền", width: 20 },
    { key: "level", header: "Cấp của phòng ban", width: 18 },
    { key: "id", header: "ID", width: 38 },
    { key: "parentId", header: "ID phòng ban cha", width: 38 }
  ];

  constructor(private readonly prisma: PrismaService, private readonly registry: ImportExportRegistry) {}

  onModuleInit() {
    this.registry.registerExport(this);
  }

  parseParams(params: unknown): Params {
    const input = (params ?? {}) as Record<string, unknown>;
    const status = input.status ?? "active";
    if (status !== "active" && status !== "archived") throw new BadRequestException("Trạng thái không hợp lệ.");
    return { status, ...exportSelection(input, this.columns) };
  }

  async rows({ status, ids }: Params) {
    const all = await this.prisma.department.findMany({ include: { parent: named, businessUnitItem: named, departmentTypeItem: named }, orderBy: DEPARTMENT_ORDER });
    const parentOf = new Map(all.map(({ id, parentId }) => [id, parentId]));
    const level = (id: string) => {
      const seen = new Set<string>();
      for (let current: string | null | undefined = id; current && !seen.has(current); current = parentOf.get(current)) seen.add(current);
      return seen.size;
    };
    const wanted = ids && new Set(ids);
    const picked = all.filter((department) => department.status === status && (!wanted || wanted.has(department.id)));
    // Parents before their children, as the page lists them.
    const inside = new Set(picked.map(({ id }) => id));
    const children = new Map<string | null, typeof picked>();
    for (const department of picked) {
      const key = department.parentId && inside.has(department.parentId) ? department.parentId : null;
      children.set(key, [...children.get(key) ?? [], department]);
    }
    const ordered: typeof picked = [];
    const walk = (parentId: string | null) => {
      for (const department of children.get(parentId) ?? []) {
        ordered.push(department);
        walk(department.id);
      }
    };
    walk(null);

    return ordered.map((department): Record<string, CellValue> => ({
      code: department.code,
      name: department.name,
      management: department.isManagementUnit ? "Có" : "Không",
      createdAt: department.createdAt,
      parent: department.parent?.name ?? null,
      businessUnit: department.businessUnitItem?.name ?? null,
      departmentType: department.departmentTypeItem?.name ?? null,
      description: department.description,
      structure: PERMISSION_STRUCTURES[department.permissionStructure] ?? department.permissionStructure,
      level: level(department.id),
      id: department.id,
      parentId: department.parentId
    }));
  }

  // The user picks the columns and their order.
  async sheets(params: Params) {
    const columns = pickedColumns(this.columns, params.fields);
    return [{ title: "Sheet1", columns, rows: await this.rows(params) }];
  }

  fileName() {
    return `phong-ban-chi-nhanh-${new Date().toISOString().slice(0, 10)}.xlsx`;
  }
}
