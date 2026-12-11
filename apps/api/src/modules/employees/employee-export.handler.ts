import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import type { EmployeeStatus, Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { ExportHandler, TransferContext } from "../../common/import-export/import-export.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { EMPLOYEE_LIST_FILTER_FIELDS, EMPLOYEE_LIST_TABS, employeeListWhere, employeeTabWhere, type EmployeeListFilters, type EmployeeListTab } from "./employee-list-query";
import { EMPLOYEE_DIRECTORY_KEYS } from "./employee-permissions";

// status: one status or a comma-separated list ("active,onboarding,offboarding").
type EmployeeExportParams = EmployeeListFilters & { statuses?: EmployeeStatus[]; filter?: EmployeeListTab };

const STATUS_LABELS: Record<EmployeeStatus, string> = {
  active: "Đang làm việc",
  onboarding: "Đang tiếp nhận",
  offboarding: "Đang nghỉ việc",
  resigned: "Đã nghỉ việc"
};

// Employee directory export (HR-30), limited to the requester's data scope like GET /employees.
@Injectable()
export class EmployeeExportHandler implements ExportHandler<EmployeeExportParams>, OnModuleInit {
  readonly type = "employees";
  readonly title = "Hồ sơ nhân sự";
  readonly permissionKeys = EMPLOYEE_DIRECTORY_KEYS;
  readonly columns = [
    { key: "code", header: "Mã nhân sự" },
    { key: "fullName", header: "Họ và tên", width: 28 },
    { key: "department", header: "Phòng ban", width: 24 },
    { key: "position", header: "Vị trí", width: 24 },
    { key: "jobTitle", header: "Chức danh", width: 24 },
    { key: "manager", header: "Quản lý trực tiếp", width: 28 },
    { key: "status", header: "Trạng thái", width: 18 },
    { key: "employeeType", header: "Loại nhân sự", width: 18 },
    { key: "startDate", header: "Ngày vào làm" },
    { key: "officialStartDate", header: "Ngày chính thức" },
    { key: "email", header: "Email tài khoản", width: 30 },
    { key: "attendanceCode", header: "Mã chấm công" }
  ];

  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly registry: ImportExportRegistry
  ) {}

  onModuleInit() {
    this.registry.registerExport(this);
  }

  parseParams(params: unknown): EmployeeExportParams {
    const input = (params ?? {}) as Record<string, unknown>;
    const result: EmployeeExportParams = {};

    if (input.status !== undefined) {
      const statuses = typeof input.status === "string" ? input.status.split(",").map((status) => status.trim()) : [];
      if (statuses.length === 0 || statuses.some((status) => !Object.hasOwn(STATUS_LABELS, status))) throw new BadRequestException("Unknown employee status");
      result.statuses = statuses as EmployeeStatus[];
    }
    for (const field of EMPLOYEE_LIST_FILTER_FIELDS) {
      const value = input[field];
      if (value === undefined) continue;
      if (typeof value !== "string" || !value.trim() || value.length > 128) throw new BadRequestException(`${field} must be a string of up to 128 characters`);
      result[field] = value.trim();
    }
    if(input.labelIds!==undefined){
      if(typeof input.labelIds!=="string"||input.labelIds.length>4000||!/^[a-f0-9-]{36}(?:,[a-f0-9-]{36}){0,99}$/i.test(input.labelIds))throw new BadRequestException("Nhãn lọc không hợp lệ.");
      result.labelIds=input.labelIds;
    }
    if(input.labelMode!==undefined){if(input.labelMode!=="all"&&input.labelMode!=="any")throw new BadRequestException("Điều kiện nhãn không hợp lệ.");result.labelMode=input.labelMode;}
    if (input.q !== undefined) {
      if (typeof input.q !== "string" || input.q.length > 200) throw new BadRequestException("q must be a string of up to 200 characters");
      result.q = input.q.trim();
    }
    if (input.filter !== undefined) {
      if (!EMPLOYEE_LIST_TABS.includes(input.filter as EmployeeListTab)) throw new BadRequestException("Unknown employee list tab");
      result.filter = input.filter as EmployeeListTab;
    }
    return result;
  }

  async rows(params: EmployeeExportParams, context: TransferContext) {
    const filters: Prisma.EmployeeWhereInput[] = [employeeListWhere(this.dataScope.employeeWhere(context.scope), params)];
    if (params.statuses) filters.push({ status: { in: params.statuses } });
    if (params.filter) filters.push(employeeTabWhere(params.filter));

    const employees = await this.prisma.employee.findMany({
      where: { AND: filters },
      orderBy: { code: "asc" },
      include: {
        department: { select: { name: true } },
        position: { select: { name: true } },
        jobTitle: { select: { name: true } },
        manager: { select: { fullName: true } },
        userAccount: { select: { email: true } }
      }
    });

    return employees.map((employee) => ({
      code: employee.code,
      fullName: employee.fullName,
      department: employee.department.name,
      position: employee.position?.name ?? null,
      jobTitle: employee.jobTitle?.name ?? employee.title,
      manager: employee.manager?.fullName ?? null,
      status: STATUS_LABELS[employee.status],
      employeeType: employee.employeeType,
      startDate: employee.startDate,
      officialStartDate: employee.officialStartDate,
      email: employee.userAccount?.email ?? null,
      attendanceCode: employee.attendanceCode
    }));
  }

  fileName() {
    return `ho-so-nhan-su-${new Date().toISOString().slice(0, 10)}.xlsx`;
  }
}
