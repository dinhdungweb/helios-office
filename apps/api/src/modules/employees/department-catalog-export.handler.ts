import { Injectable, OnModuleInit } from "@nestjs/common";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { CellValue, ExportHandler } from "../../common/import-export/import-export.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { exportSelection, pickedColumns } from "./department-export.handler";
import type { AutoCreateField } from "./department-import";

type Params = { ids?: string[]; fields?: string[] };

// HR-09: Export of the tabs "Khối nghiệp vụ" and "Loại phòng ban".
abstract class CatalogExportHandler implements ExportHandler<Params>, OnModuleInit {
  abstract readonly type: string;
  abstract readonly title: string;
  protected abstract readonly kind: AutoCreateField;
  protected abstract readonly file: string;
  abstract readonly columns: { key: string; header: string; width: number }[];
  readonly permissionKeys = ["employees.department.manage", "system.accounts.manage"];

  constructor(private readonly prisma: PrismaService, private readonly registry: ImportExportRegistry) {}

  onModuleInit() {
    this.registry.registerExport(this);
  }

  parseParams(params: unknown): Params {
    return exportSelection(params, this.columns);
  }

  async rows({ ids }: Params) {
    const used = { where: { status: "active" as const }, select: { name: true }, orderBy: { code: "asc" as const } };
    const rows = await this.prisma.departmentCatalog.findMany({
      where: { kind: this.kind, ...(ids ? { id: { in: ids } } : {}) }, include: { unitOf: used, typeOf: used }, orderBy: [{ createdAt: "desc" }, { id: "desc" }]
    });
    const accounts = await this.prisma.userAccount.findMany({
      where: { id: { in: rows.flatMap(({ createdById, updatedById }) => [createdById, updatedById]).filter((id): id is string => id !== null) } },
      select: { id: true, displayName: true }
    });
    const names = new Map(accounts.map(({ id, displayName }) => [id, displayName]));
    return rows.map((row): Record<string, CellValue> => ({
      name: row.name,
      departments: [...row.unitOf, ...row.typeOf].map(({ name }) => name).join(", ") || null,
      status: row.active ? "Hoạt động" : "Không hoạt động",
      createdAt: row.createdAt,
      createdBy: names.get(row.createdById ?? "") ?? null,
      updatedBy: names.get(row.updatedById ?? "") ?? null,
      updatedAt: row.updatedAt
    }));
  }

  async sheets(params: Params) {
    return [{ title: "Sheet1", columns: pickedColumns(this.columns, params.fields), rows: await this.rows(params) }];
  }

  fileName() {
    return `${this.file}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  }
}

@Injectable()
export class BusinessUnitExportHandler extends CatalogExportHandler {
  readonly type = "department-units";
  readonly title = "Khối nghiệp vụ";
  protected readonly kind = "businessUnit";
  protected readonly file = "khoi-nghiep-vu";
  readonly columns = [
    { key: "name", header: "Tên nghiệp vụ", width: 32 },
    { key: "departments", header: "Phòng ban", width: 48 },
    { key: "status", header: "Trạng thái", width: 18 },
    { key: "createdAt", header: "Ngày tạo", width: 14 },
    { key: "createdBy", header: "Người tạo", width: 24 }
  ];

  constructor(prisma: PrismaService, registry: ImportExportRegistry) { super(prisma, registry); }
}

@Injectable()
export class DepartmentTypeExportHandler extends CatalogExportHandler {
  readonly type = "department-types";
  readonly title = "Loại phòng ban";
  protected readonly kind = "departmentType";
  protected readonly file = "loai-phong-ban";
  readonly columns = [
    { key: "name", header: "Tiêu đề", width: 32 },
    { key: "status", header: "Trạng thái", width: 18 },
    { key: "createdBy", header: "Người tạo", width: 24 },
    { key: "createdAt", header: "Ngày tạo", width: 14 },
    { key: "updatedBy", header: "Người sửa", width: 24 },
    { key: "updatedAt", header: "Ngày sửa", width: 14 }
  ];

  constructor(prisma: PrismaService, registry: ImportExportRegistry) { super(prisma, registry); }
}
