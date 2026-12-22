import { BadRequestException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { ImportExportRegistry } from "../../common/import-export/import-export.registry";
import type { ExportHandler, TransferContext } from "../../common/import-export/import-export.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";
import { addDays, displayStatus, effectiveEnd, type ContractStatus } from "./contract-rules";
import { contractTransferAccess } from "./contract-transfer-access";
import { legacyContractTypeNames } from "./contract-type-names";
import { CONTRACT_VIEW_KEYS } from "./contracts.service";

type ContractExportParams = { ids?: string[]; filter?: "active" | "expiring"; status?: "ended" };

const statusLabels: Record<ContractStatus, string> = {
  active: "Đang hiệu lực",
  not_started: "Chưa hiệu lực",
  expired: "Hết hiệu lực",
  superseded: "Đã thay thế",
  terminated: "Thanh lý"
};
const iso = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
const contractExportSelect = {
  id: true, code: true, type: true, startDate: true, endDate: true, terminatedAt: true, signedDate: true, status: true,
  departmentId: true, createdAt: true,
  employee: { select: { code: true, fullName: true, department: { select: { name: true } } } },
  contractType: { select: { code: true, name: true } }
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
    private readonly registry: ImportExportRegistry
  ) {}

  onModuleInit() {
    this.registry.registerExport(this);
  }

  parseParams(input: unknown): ContractExportParams {
    const { ids, filter, status } = (input ?? {}) as Record<string, unknown>;
    if (filter !== undefined && filter !== "active" && filter !== "expiring") throw new BadRequestException("Bộ lọc hợp đồng không hợp lệ.");
    if (status !== undefined && status !== "ended") throw new BadRequestException("Trạng thái hợp đồng không hợp lệ.");
    if (ids === undefined) return { filter, status };
    const parts = typeof ids === "string" ? ids.split(",") : [];
    // Full-directory exports also send IDs. 50,000 comma-separated UUIDs fit the 2 MiB JSON limit.
    if (!parts.length || parts.length > 50_000 || parts.some((id) => !/^[A-Za-z0-9_-]{1,100}$/.test(id))) {
      throw new BadRequestException("Danh sách hợp đồng đã chọn không hợp lệ.");
    }
    return { filter, status, ids: [...new Set(parts)] };
  }

  async rows(params: ContractExportParams, context: TransferContext) {
    const { employeeWhere } = await contractTransferAccess(this.prisma, this.scopes, context, this.permissionKeys);
    const records = await this.prisma.contract.findMany({
      where: { employee: employeeWhere, ...(params.ids ? { id: { in: params.ids } } : {}) },
      select: contractExportSelect,
      orderBy: params.ids ? undefined : [{ startDate: "desc" }, { createdAt: "desc" }, { id: "asc" }]
    });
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
        where: { id: { in: departmentIds } }, select: { id: true, name: true }
      }),
      legacyContractTypeNames(this.prisma, selected.map(({ row }) => row))
    ]);
    const departments = new Map(departmentRows.map(({ id, name }) => [id, name]));
    return selected.map(({ row, status, end }) => ({
      code: row.code, employeeCode: row.employee.code, fullName: row.employee.fullName,
      department: departments.get(row.departmentId ?? "") ?? row.employee.department.name,
      contractTypeCode: row.contractType?.code ?? row.type, contractType: row.contractType?.name ?? typeNames.get(row.type) ?? row.type,
      signedDate: row.signedDate, startDate: row.startDate, endDate: end ? new Date(`${end}T00:00:00Z`) : null,
      status: statusLabels[status], createdAt: row.createdAt
    }));
  }

  fileName() {
    return `hop-dong-lao-dong-${iso(companyDay())}.xlsx`;
  }
}
