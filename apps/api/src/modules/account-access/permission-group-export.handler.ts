import { Injectable, OnModuleInit } from "@nestjs/common";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { CellValue, ExportHandler } from "../../common/import-export/import-export.types";
import { exportSelection, pickedColumns } from "../employees/department-export.handler";
import { isSystemGroup, PermissionGroupsService } from "./permission-groups.service";

type Params = { ids?: string[]; fields?: string[] };
const yes = (value: boolean) => (value ? "Có" : "Không");

// AU-08: Export of "Danh sách nhóm".
@Injectable()
export class PermissionGroupExportHandler implements ExportHandler<Params>, OnModuleInit {
  readonly type = "user-groups";
  readonly title = "Nhóm người dùng";
  readonly permissionKeys = ["system.accounts.manage"];
  readonly columns = [
    { key: "name", header: "Tên nhóm", width: 36 },
    { key: "systemAdmin", header: "Quản trị hệ thống", width: 18 },
    { key: "isDefault", header: "Nhóm mặc định", width: 16 },
    { key: "activeAccounts", header: "Tài khoản hoạt động", width: 20 },
    { key: "lockedAccounts", header: "Tài khoản bị khóa", width: 18 },
    { key: "licensePlan", header: "Loại tài khoản", width: 18 },
    { key: "createdBy", header: "Người tạo", width: 24 },
    { key: "updatedBy", header: "Người sửa", width: 24 },
    { key: "createdAt", header: "Ngày tạo", width: 14 },
    { key: "updatedAt", header: "Ngày sửa", width: 14 }
  ];

  constructor(private readonly groups: PermissionGroupsService, private readonly registry: ImportExportRegistry) {}

  onModuleInit() {
    this.registry.registerExport(this);
  }

  parseParams(params: unknown): Params {
    return exportSelection(params, this.columns);
  }

  async rows({ ids }: Params) {
    const wanted = ids && new Set(ids);
    return (await this.groups.list())
      .filter(({ id }) => !wanted || wanted.has(id))
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
      .map((group): Record<string, CellValue> => ({
        name: group.name, systemAdmin: yes(isSystemGroup(group.permissionKeys)), isDefault: yes(group.isDefault),
        activeAccounts: group.activeAccounts, lockedAccounts: group.lockedAccounts, licensePlan: group.licensePlan.toUpperCase(),
        createdBy: group.createdBy?.name ?? null, updatedBy: group.updatedBy?.name ?? null, createdAt: group.createdAt, updatedAt: group.updatedAt
      }));
  }

  async sheets(params: Params) {
    return [{ title: "Sheet1", columns: pickedColumns(this.columns, params.fields), rows: await this.rows(params) }];
  }

  fileName() {
    return `nhom-nguoi-dung-${new Date().toISOString().slice(0, 10)}.xlsx`;
  }
}
