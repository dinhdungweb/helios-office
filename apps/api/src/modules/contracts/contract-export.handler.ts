import { BadRequestException, ForbiddenException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { ExportHandler, TransferContext } from "../../common/import-export/import-export.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";
import { addDays, displayStatus, effectiveEnd, type ContractStatus } from "./contract-rules";
import { contractTransferAccess } from "./contract-transfer-access";
import { legacyContractTypeNames } from "./contract-type-names";
import { maskedExport } from "./contract-masked-pay";
import { exportPay } from "./contract-export-pay";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ContractsService, CONTRACT_VIEW_KEYS } from "./contracts.service";

import { attendanceListColumns } from "../../common/import-export/spreadsheet";
import type { ExportSheet } from "../../common/import-export/import-export.types";
import { checkedFields, exportCatalog, isPayField, extraSelect, extraValues, parseContractFields, projectFields } from "./contract-export-fields";

type ContractExportParams = { allFields?: boolean; salaryIds?: string[]; fields?: string[]; ids?: string[]; filter?: "active" | "expiring"; status?: "ended" };

const statusLabels: Record<ContractStatus, string> = {
  active: "Đang hiệu lực",
  not_started: "Chưa hiệu lực",
  expired: "Hết hiệu lực",
  superseded: "Đã thay thế",
  terminated: "Đã thanh lý"
};
const iso = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
const contractExportSelect = {
  id: true, code: true, type: true, startDate: true, endDate: true, terminatedAt: true, signedDate: true, status: true,
  departmentId: true, createdAt: true,
  employee: { select: { code: true, fullName: true, department: { select: { name: true } } } },
  contractType: { select: { code: true, name: true, isProbation: true } }
} satisfies Prisma.ContractSelect;

@Injectable()
export class ContractExportHandler implements ExportHandler<ContractExportParams>, OnModuleInit {
  readonly type = "contracts";
  readonly title = "Hợp đồng lao động";
  readonly permissionKeys = CONTRACT_VIEW_KEYS;
  readonly columns = [
    { key: "code", header: "Mã hợp đồng" },
    { key: "employeeCode", header: "Mã nhân sự" },
    { key: "fullName", header: "Tên nhân sự", width: 28 },
    { key: "department", header: "Phòng ban", width: 24 },
    { key: "contractTypeCode", header: "Mã loại hợp đồng" },
    { key: "contractType", header: "Tên hợp đồng", width: 28 },
    { key: "signedDate", header: "Ngày ký" },
    { key: "startDate", header: "Hiệu lực từ ngày" },
    { key: "endDate", header: "Đến ngày" },
    { key: "status", header: "Tình trạng" },
    { key: "createdAt", header: "Ngày tạo" }
  ];

  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly registry: ImportExportRegistry,
    private readonly contracts: ContractsService
  ) {}

  onModuleInit() {
    this.registry.registerExport(this);
  }

  parseParams(input: unknown): ContractExportParams {
    const { ids, filter, status, fields, allFields } = (input ?? {}) as Record<string, unknown>;
    if (filter !== undefined && filter !== "active" && filter !== "expiring") throw new BadRequestException("Bộ lọc hợp đồng không hợp lệ.");
    if (status !== undefined && status !== "ended") throw new BadRequestException("Trạng thái hợp đồng không hợp lệ.");
    const options = { filter, status, ...parseContractFields(fields) } as ContractExportParams;
    if (allFields !== undefined) {
      if (allFields !== "1" || fields !== undefined) throw new BadRequestException("Lựa chọn trường không hợp lệ.");
      options.allFields = true;
    }
    if (ids === undefined) return options;
    const parts = typeof ids === "string" ? ids.split(",") : [];
    // Full-directory exports also send IDs. 50,000 comma-separated UUIDs fit the 2 MiB JSON limit.
    if (!parts.length || parts.length > 50_000 || parts.some((id) => !/^[A-Za-z0-9_-]{1,100}$/.test(id))) {
      throw new BadRequestException("Danh sách hợp đồng đã chọn không hợp lệ.");
    }
    return { ...options, ids: [...new Set(parts)] };
  }

  private async payCatalog(user: AuthenticatedUser) {
    const components = await this.contracts.salaryExportComponents(user);
    if (!components) throw new ForbiddenException("Không có quyền xem lương hợp đồng.");
    return exportCatalog(components);
  }

  async prepareExport(params: ContractExportParams, user: AuthenticatedUser) {
    if (!params.allFields && !params.fields?.some(isPayField)) return params;
    if (!params.ids?.length) throw new BadRequestException("Chưa chọn hợp đồng để export lương.");
    const catalog = await this.payCatalog(user);
    // Helios-specific insurance and type code remain available for explicit selections.
    const fields = params.allFields
      ? catalog.filter(f => f.key !== "insuranceAmount" && f.key !== "contractTypeCode").map(f => f.key)
      : checkedFields(params.fields, catalog).map(f => f.key);
    await this.contracts.assertExportScope(user, params.ids);
    // Freeze the permitted subset server-side, never trust salaryIds supplied by a caller.
    const salaryIds = await this.contracts.salaryExportIds(user, params.ids);
    return { ...params, fields, salaryIds };
  }

  async authorizeDownload(params: ContractExportParams, user: AuthenticatedUser) {
    if (!params.fields?.some(isPayField)) return;
    await this.contracts.assertExportScope(user, params.ids ?? []);
    const ids = params.salaryIds;
    // [] is a server-authorized masked workbook. Missing authorization metadata is invalid.
    if (!ids || (ids.length && (await this.contracts.salaryExportIds(user, ids)).length !== ids.length))
      throw new ForbiddenException("Quyền xem lương đã thay đổi. Vui lòng export lại.");
  }

  async sheets(params: ContractExportParams, context: TransferContext): Promise<ExportSheet[]> {
    const { fields, rows: data } = await this.build(params, context);
    const rows: ExportSheet["rows"] = data;
    if (!fields) return [{ title: this.title, columns: this.columns, rows }];
    const columns = attendanceListColumns(fields.map(({ key, header }) => ({ key, header })), rows);
    // Trial measures the longest individual line, not the concatenation of salary periods.
    for (const column of columns) {
      if (column.key !== "salaryText" && column.key !== "salaryRows") continue;
      let length = column.header.length;
      for (const row of rows) {
        for (const line of String(row[column.key] ?? "").split("\n")) length = Math.max(length, line.length);
      }
      column.width = Math.min(60, (length * 12 + 20) / 10);
    }
    return [{ title: "Sheet1", layout: "attendance-list", columns, rows }];
  }

  async rows(params: ContractExportParams, context: TransferContext) {
    return (await this.build(params, context)).rows;
  }

  private async build(params: ContractExportParams, context: TransferContext) {
    const { employeeWhere, user } = await contractTransferAccess(this.prisma, this.scopes, context, this.permissionKeys);
    const withPay = params.fields?.some(isPayField);
    const fields = params.fields ? checkedFields(params.fields, withPay ? await this.payCatalog(user) : undefined) : null;
    if (withPay) await this.authorizeDownload(params, user);
    const query = {
      where: { employee: employeeWhere, ...(params.ids ? { id: { in: params.ids } } : {}) },
      orderBy: params.ids ? undefined : [{ startDate: "desc" }, { createdAt: "desc" }, { id: "asc" }]
    } satisfies Prisma.ContractFindManyArgs;
    const extended = params.fields?.some(key => !isPayField(key) && !this.columns.some(column => column.key === key))
      ? await this.prisma.contract.findMany({ ...query, select: { ...contractExportSelect, ...extraSelect } })
      : null;
    const records = extended ?? await this.prisma.contract.findMany({ ...query, select: contractExportSelect });
    // SQL IN does not preserve order. Only replay records still in scope when the worker runs.
    let ordered = records;
    if (params.ids) {
      const byId = new Map(records.map(row => [row.id, row]));
      ordered = params.ids.flatMap(id => byId.get(id) ?? []);
    }
    const today = iso(companyDay())!;
    const deadline = addDays(today, 45);
    const selected = ordered.flatMap((row) => {
      const dates = { status: row.status, startDate: iso(row.startDate)!, endDate: iso(row.endDate), terminatedAt: iso(row.terminatedAt) };
      const status = displayStatus(dates, today);
      const end = effectiveEnd(dates);
      if (params.status === "ended" && !["expired", "superseded", "terminated"].includes(status)) return [];
      if (params.filter && status !== "active") return [];
      if (params.filter === "expiring" && (!end || end < today || end > deadline)) return [];
      return [{ row, status, end }];
    });
    const departmentIds = [...new Set(selected.flatMap(({ row }) => row.departmentId ? [row.departmentId] : []))];
    const [departmentRows, typeNames] = await Promise.all([
      this.prisma.department.findMany({
        where: { id: { in: departmentIds } }, select: { id: true, name: true, code: true }
      }),
      legacyContractTypeNames(this.prisma, selected.map(({ row }) => row))
    ]);
    const departments = new Map(departmentRows.map(({ id, name }) => [id, name]));
    const base = selected.map(({ row, status, end }) => ({
      code: row.code, employeeCode: row.employee.code, fullName: row.employee.fullName,
      department: departments.get(row.departmentId ?? "") ?? row.employee.department.name,
      contractTypeCode: row.contractType?.code ?? row.type, contractType: row.contractType?.name ?? typeNames.get(row.type) ?? row.type,
      signedDate: row.signedDate, startDate: row.startDate, endDate: end ? new Date(`${end}T00:00:00Z`) : null,
      status: statusLabels[status], createdAt: row.createdAt
    }));
    if (!fields || !params.fields) return { fields, rows: base };
    const allowed = new Set(params.salaryIds);
    const pay = await maskedExport(this.prisma,
      withPay ? selected.map(r => r.row.id).filter(id => !allowed.has(id)) : [], params.fields, employeeWhere);
    if (withPay) {
      const ids = selected.map(r => r.row.id).filter(id => allowed.has(id));
      for (let i = 0; i < ids.length; i += 500) {
        const batch = await this.contracts.contractPay(user, ids.slice(i, i + 500));
        for (const [id, value] of Object.entries(batch)) pay.set(id, exportPay(value));
      }
    }
    const byId = new Map(extended?.map(r => [r.id, r]));
    const values = extended ? await extraValues(this.prisma, selected.map(({row}) => byId.get(row.id)!), params.fields, employeeWhere) : null;
    const codes = new Map(departmentRows.map(d => [d.id, d.code]));
    const rows = projectFields(fields, selected.map(({row, status}, i) => ({
      ...base[i], current: status === "active" ? "Có" : "Không",
      type: row.contractType?.isProbation ? "Hợp đồng thử việc" : row.endDate ? "Hợp đồng xác định thời hạn" : "Hợp đồng không xác định thời hạn",
      ...values?.(byId.get(row.id)!, codes.get(row.departmentId ?? "")), ...pay.get(row.id)
    })));
    return { fields, rows };
  }

  fileName() {
    return `hop-dong-lao-dong-${iso(companyDay())}.xlsx`;
  }
}
