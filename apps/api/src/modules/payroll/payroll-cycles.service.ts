import { PayrollAttendanceSourceService } from "./payroll-attendance-source.service";
import {capturePayrollTemplateSource,type PayrollTemplateSource} from "./payroll-attendance-template-source";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService, descendantsOf } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { writeSheet } from "../../common/import-export/spreadsheet";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { columnDisplay, type CycleConfiguration } from "./payroll-cycle-configuration";
import type { CreatePayrollCycleDto, ExportPayrollSummaryDto } from "./payroll-cycle.dto";
import { employedDuringPayroll } from "./payroll-cycle-scope";
import { readPayrollSettings } from "./payroll-settings";
import { summarizePayrollRows } from "./payroll-cycle-summary";
import { repeatsEmployee } from "./payroll-system-keys";
import { openPayrollCalculation, openPayrollFieldNotes, openPayrollImportData, payrollAmounts } from "./payroll-money";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";
import { usesPiecework } from "./payroll-piecework";
import type { ImportColumn } from "./payroll-workbook";
import { templateDefaults, templateOutputColumns } from "./payroll-template-configuration";
import { payrollViewerPolicy } from "./payroll-viewer-policy";

const summary = {
  id: true, name: true, periodStart: true, periodEnd: true, status: true, templateId: true, templateVersion: true,
  createdAt: true, importedKind: true, importedKeyword: true, configurationKeyword: true, showPayslip: true, _count: { select: { items: true } },
  pinnedTemplate: { select: { name: true, template: { select: { code: true } } } }
} satisfies Prisma.PayrollCycleSelect;

const employeeExportColumns = [
  { key: "code", header: "Mã nhân sự" },
  { key: "name", header: "Họ và tên", width: 30 },
  { key: "department", header: "Phòng ban", width: 30 },
  { key: "gross", header: "Tổng thu nhập" },
  { key: "net", header: "Thực lĩnh" },
  { key: "currency", header: "Tiền tệ" }
];

const payrollManage = "permission.payroll.manage";
const payrollView = "permission.payroll.view";

// departmentIds / positionIds (AT-49) are kept on new cycles only.
type Application = { attendanceTemplate?:PayrollTemplateSource; departments: string[]; positions: string[]; restricted: boolean; source?: "attendance"; departmentIds?: string[]; positionIds?: string[] };

function applicationLabel(names: string[] | undefined, restricted: boolean | undefined) {
  if (!names) return null;
  return names.length ? names.join(", ") : restricted ? "Trong phạm vi quản lý" : "Tất cả";
}

const summaryExportColumns = [
  { key: "createdBy", header: "Tạo bởi" },
  { key: "progress", header: "% Tính toán" },
  { key: "name", header: "Tên bảng lương", width: 48 },
  { key: "status", header: "Trạng thái" },
  { key: "departments", header: "Phòng ban áp dụng", width: 32 },
  { key: "positions", header: "Vị trí áp dụng", width: 32 },
  { key: "employees", header: "Nhân sự" },
  { key: "amount", header: "Tổng tiền", width: 24 },
  { key: "createdAt", header: "Ngày tạo" },
  { key: "keyword", header: "Từ khóa" },
  { key: "period", header: "Thời gian áp dụng", width: 24 },
  { key: "template", header: "Loại bảng lương", width: 24 }
];

const statusLabels = {
  draft: "Chưa chốt", reviewing: "Đang duyệt", approved: "Đã duyệt", published: "Đã công bố", locked: "Đã chốt"
};

function amountCell(amount: Prisma.Decimal | null) {
  if (amount === null) return null;
  return amount.sd() <= 15 ? amount.toNumber() : amount.toFixed();
}

@Injectable()
export class PayrollCyclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService,
    private readonly attendance: PayrollAttendanceSourceService
  ) {}

  async listSummaries(user: AuthenticatedUser, cycleIds?: string[]) {
    const scope = await this.scopes.resolve(user, cycleIds ? [payrollManage] : [payrollView, payrollManage]);
    const employeeAccess = this.scopes.viaEmployee(scope);
    const cycles = await this.prisma.payrollCycle.findMany({
      where: { deletedAt: null, ...(cycleIds && { id: { in: cycleIds } }) },
      orderBy: [{ periodStart: "desc" }, { name: "asc" }, { id: "asc" }],
      select: { ...summary, application: true, configuration: true, pinnedTemplate: { select: { ...summary.pinnedTemplate.select, columns: true } }, _count: { select: { items: { where: employeeAccess } } } }
    });
    if (!cycles.length) return [];
    const viewerWhere = await payrollViewerPolicy(this.prisma, user, cycles.map(row => row.configuration));
    const cycleAccess = { OR: cycles.map(row => ({ payrollCycleId: row.id, ...(viewerWhere(row.configuration) && { employee: viewerWhere(row.configuration)! }) })) };

    const ids = cycles.map(({ id }) => id);
    const [creationLogs, memberships, results] = await Promise.all([this.prisma.auditLog.findMany({
      where: {
        action: "payroll_cycle.create",
        entityType: "PayrollCycle",
        entityId: { in: ids }
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      distinct: ["entityId"],
      select: {
        entityId: true,
        actorAccount: { select: { displayName: true } },
        employee: { select: { fullName: true } }
      }
    }), this.prisma.payrollCycleMember.findMany({
      where: { payrollCycleId: { in: ids }, AND: [employeeAccess, cycleAccess] },
      select: { payrollCycleId: true, employeeId: true }
    }), this.prisma.payrollItem.findMany({
      where: { payrollCycleId: { in: ids }, AND: [employeeAccess, cycleAccess] },
      select: { payrollCycleId: true, employeeId: true, netAmount: true, amountsCipher: true, currency: true }
    })]);
    const creators = new Map(creationLogs.map(({ entityId, actorAccount, employee }) => [
      entityId, actorAccount?.displayName || employee?.fullName || null
    ]));

    const members = new Map<string, Set<string>>();
    for (const { payrollCycleId, employeeId } of memberships) {
      const group = members.get(payrollCycleId) ?? new Set<string>();
      group.add(employeeId);
      members.set(payrollCycleId, group);
    }
    const totals = new Map<string, Map<string, Prisma.Decimal>>();
    const calculated = new Map<string, Set<string>>();
    for (const row of results) {
      const { payrollCycleId, employeeId, currency } = row;
      const group = totals.get(payrollCycleId) ?? new Map<string, Prisma.Decimal>();
      group.set(currency, (group.get(currency) ?? new Prisma.Decimal(0)).plus(payrollAmounts(this.pii, row).net));
      totals.set(payrollCycleId, group);
      const finished = calculated.get(payrollCycleId) ?? new Set<string>();
      finished.add(employeeId);
      calculated.set(payrollCycleId, finished);
    }
    if (!cycleIds && totals.size) {
      await this.prisma.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId: user.account?.employeeId, actorAccountId: user.account?.id,
          action: "payroll_cycle.summary.view", entityType: "PayrollCycle", entityId: "list",
          afterValue: { scope: scope.level, listedCycles: cycles.length, cyclesWithTotals: totals.size }
        }
      });
    }
    return cycles.map(({ application: value, pinnedTemplate, configuration, ...cycle }) => {
      const application = value as Application | null;
      const finished = calculated.get(cycle.id);
      const memberIds = members.get(cycle.id);
      const employeeCount = new Set([...(memberIds ?? []), ...(finished ?? [])]).size;
      const currencyTotals = [...(totals.get(cycle.id) ?? [])].sort(([left], [right]) => left.localeCompare(right));
      return {
        ...cycle,
        _count: { items: finished?.size ?? 0 },
        createdBy: creators.get(cycle.id) ?? null,
        pinnedTemplate: pinnedTemplate && { name: pinnedTemplate.name, template: pinnedTemplate.template },
        usesPiecework: usesPiecework((pinnedTemplate?.columns ?? []) as unknown as PayrollPreviewColumnDto[]),
        applicationDepartments: applicationLabel(application?.departments, application?.restricted),
        // The rest of the configuration (viewer assignments) stays out of the list.
        payrollMethod: (configuration as CycleConfiguration | null)?.payrollMethod ?? null,
        source: application?.source ?? "manual",
        attendanceTemplate:application?.attendanceTemplate?{id:application.attendanceTemplate.templateId,name:application.attendanceTemplate.name,month:application.attendanceTemplate.month,from:application.attendanceTemplate.from,to:application.attendanceTemplate.to,lockedAt:application.attendanceTemplate.lockedAt}:null,
        applicationPositions: applicationLabel(application?.positions, application?.restricted),
        applicationDepartmentNames: application?.departments,
        applicationPositionNames: application?.positions,
        employeeCount,
        calculationProgress: (application || memberIds?.size) && employeeCount > 0 ? Math.floor((finished?.size ?? 0) * 100 / employeeCount) : null,
        totals: currencyTotals.map(([currency, amount]) => ({ currency, amount: amount.toFixed() }))
      };
    }).filter(row => !viewerWhere(cycles.find(cycle => cycle.id === row.id)?.configuration) || row.employeeCount > 0);
  }

  async exportSummaries(user: AuthenticatedUser, ids: string[], fields?: ExportPayrollSummaryDto["fields"]) {
    const summaries = await this.listSummaries(user, ids);
    if (summaries.length !== ids.length) throw new NotFoundException("Có bảng lương không còn trong danh sách.");
    const columns = fields
      ? fields.map((key) => summaryExportColumns.find((column) => column.key === key)!)
      : summaryExportColumns.slice(0, 9);
    const body = await writeSheet("Danh sách bảng lương", columns, summaries.map((row) => ({
      createdBy: row.createdBy,
      progress: row.calculationProgress === null ? null : `${row.calculationProgress}%`,
      name: row.name,
      status: statusLabels[row.status],
      departments: row.applicationDepartments,
      positions: row.applicationPositions,
      employees: row.employeeCount,
      amount: row.totals.length === 1 && row.totals[0].currency === "VND" ? amountCell(new Prisma.Decimal(row.totals[0].amount)) :
        row.totals.length ? row.totals.map(({ amount, currency }) => `${amount} ${currency}`).join(", ") : null,
      createdAt: row.createdAt,
      keyword: row.configurationKeyword ?? row.importedKeyword ?? row.pinnedTemplate?.template.code ?? null,
      period: `${row.periodStart.toISOString().slice(0, 10)} – ${row.periodEnd.toISOString().slice(0, 10)}`,
      template: row.pinnedTemplate?.name ?? (row.importedKind === "primary" ? "Chính" : row.importedKind === "secondary" ? "Phụ" : null)
    })));
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        action: "payroll_cycle.summary.export", entityType: "PayrollCycle", entityId: "list",
        afterValue: { cycleIds: summaries.map(({ id }) => id), fields: columns.map(({ key }) => key) }
      }
    });
    return { body, fileName: "danh-sach-bang-luong.xlsx" };
  }

  async scopeOptions(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, [payrollManage]);
    return this.getScopeOptions(this.prisma, scope);
  }

  private async getScopeOptions(db: Prisma.TransactionClient, scope: ResolvedScope) {
    const employeeAccess = this.scopes.employeeWhere(scope);
    const access = scope.level === "company" ? {} : { employees: { some: employeeAccess } };
    const select = { id: true, name: true };
    const [departments, positions] = await Promise.all([
      db.department.findMany({ where: { status: "active", ...access }, select, orderBy: { name: "asc" } }),
      db.jobPosition.findMany({ where: { status: "active", ...access }, select, orderBy: { name: "asc" } })
    ]);
    return { departments, positions };
  }

  async readItems(user: AuthenticatedUser, id: string) {
    const { items, scope, importedColumns, members, pinnedTemplate, calculationOutputs, configuration } =
      await this.itemsInScope(user, id, [payrollView, payrollManage], true);
    const settings = configuration as CycleConfiguration | null;
    const templateColumns = columnDisplay((pinnedTemplate?.columns ?? []) as unknown as PayrollPreviewColumnDto[], settings)
      .filter((column) => !repeatsEmployee(column));
    const canManage = user.account?.adminRole === "system_admin" || user.account?.effectivePermissionKeys.includes(payrollManage);
    const manageScope = canManage ? await this.scopes.resolve(user, [payrollManage]) : null;
    const mayEdit = (employeeId: string, departmentId: string) => Boolean(manageScope && (
      manageScope.level === "company" || manageScope.employeeIds.includes(employeeId) || manageScope.departmentIds.includes(departmentId)
    ));
    const readable = items.map(({ amountsCipher, importedDataCipher, calculationCipher, fieldNotesCipher, employee, ...row }) => {
      const { gross, net } = payrollAmounts(this.pii, { ...row, amountsCipher });
      const calculation = openPayrollCalculation(this.pii, calculationCipher);
      const canEdit = mayEdit(employee.id, employee.department.id);
      const isOwn = employee.id === user.account?.employeeId;
      const fieldNotes = (canEdit || isOwn ? openPayrollFieldNotes(this.pii, fieldNotesCipher) : [])
        .filter((note) => canEdit || note.employeeVisible)
        .map(({ field, segment, text }) => ({ field, segment, text }));
      return {
        id: row.id, currency: row.currency, employee, grossAmount: gross, netAmount: net,
        canEdit,
        imported: openPayrollImportData(this.pii, importedDataCipher), fieldNotes,
        calculation: calculation && { totals: calculation.totals, segments: calculation.segments,
          ...(canEdit && { inputs: calculation.inputs, problems: calculation.problems, revision: row.updatedAt.toISOString() }) }
      };
    });
    const extra = columnDisplay((importedColumns as ImportColumn[] | null) ?? [], settings);
    const directory = readable.length ? await this.prisma.department.findMany({
      where: scope === "company" ? undefined : { id: { in: [...new Set(readable.map((row) => row.employee.department.id))] } },
      select: { id: true, name: true, parentId: true }
    }) : [];
    const grouped = summarizePayrollRows(readable, {
      calculation: templateColumns.filter(({ inputType, showInSummary }) => inputType !== "text" && showInSummary !== false).map(({ key }) => key),
      excel: extra.map(({ key }) => key),
      aggregates: Object.fromEntries(templateColumns.map(column => [`calc_${column.key}`, column.summaryAggregate ?? "sum"]))
    }, directory);
    await this.auditItems(user, id, "view", scope, items.length);
    return {
      importedColumns: extra,
      calculationOutputs,
      templateColumns: canManage ? templateColumns : templateColumns.map(({ key, label, source, aggregate, showOnPayslip, inputType, showInSummary, summaryAggregate }) =>
        ({ key, label, source, aggregate, showOnPayslip, inputType, showInSummary, summaryAggregate })),
      pendingMembers: members?.map(({ employee }) => ({
        id: employee.id, code: employee.code, name: employee.fullName, department: employee.department.name, jobTitle: employee.jobTitle?.name,
        canEdit: mayEdit(employee.id, employee.department.id)
      })) ?? [],
      items: readable.map(({ employee, ...row }) => ({
        ...row, employeeId: employee.id, code: employee.code, name: employee.fullName, department: employee.department.name, jobTitle: employee.jobTitle?.name
      })),
      ...grouped
    };
  }

  async exportItems(user: AuthenticatedUser, id: string) {
    const { items, scope, periodStart, importedColumns, pinnedTemplate, configuration } = await this.itemsInScope(user, id, [payrollManage]);
    const settings = configuration as CycleConfiguration | null;
    const template = columnDisplay((pinnedTemplate?.columns ?? []) as unknown as PayrollPreviewColumnDto[], settings)
      .filter((column) => !repeatsEmployee(column));
    const calculated = template.map(({ key, label }) => ({ key: `calc_${key}`, header: label }));
    const extra = columnDisplay((importedColumns as ImportColumn[] | null) ?? [], settings).map(({ key, label }) => ({ key, header: label }));
    const body = await writeSheet("Bảng lương", [...employeeExportColumns, ...extra, ...calculated], items.map((row) => {
      const { gross, net } = payrollAmounts(this.pii, row);
      const values = openPayrollCalculation(this.pii, row.calculationCipher)?.totals ?? {};
      return {
        code: row.employee.code,
        name: row.employee.fullName,
        department: row.employee.department.name,
        gross: amountCell(gross),
        net: amountCell(net),
        currency: row.currency,
        ...openPayrollImportData(this.pii, row.importedDataCipher),
        ...Object.fromEntries(template.map(({ key, inputType }) => {
          const value = values[key];
          return [`calc_${key}`, value === undefined ? null : inputType !== "text" && /^-?\d+(\.\d+)?$/.test(value)
            ? amountCell(new Prisma.Decimal(value)) : value];
        }))
      };
    }));
    await this.auditItems(user, id, "export", scope, items.length);
    return { body, fileName: `bang-luong-${periodStart.toISOString().slice(0, 7)}.xlsx` };
  }

  private async itemsInScope(user: AuthenticatedUser, id: string, permissions: string[], includePending = false) {
    const scope = await this.scopes.resolve(user, permissions);
    const metadata = await this.prisma.payrollCycle.findFirst({ where: { id, deletedAt: null }, select: { configuration: true, updatedAt: true } });
    if (!metadata) throw new NotFoundException("Không tìm thấy kỳ lương.");
    const viewerWhere = (await payrollViewerPolicy(this.prisma, user, [metadata.configuration]))(metadata.configuration);
    const access = viewerWhere ? { employee: { AND: [this.scopes.employeeWhere(scope), viewerWhere] } } : this.scopes.viaEmployee(scope);
    const cycle = await this.prisma.payrollCycle.findFirst({
      where: { id, deletedAt: null, updatedAt: metadata.updatedAt,
        ...(scope.level === "company" && !viewerWhere ? {} : { OR: [{ items: { some: access } }, { members: { some: access } }] }) },
      select: {
        periodStart: true,
        importedColumns: true,
        configuration: true,
        calculationOutputs: true,
        pinnedTemplate: { select: { columns: true } },
        members: {
          where: includePending
            ? { employee: { ...access.employee, payrollItems: { none: { payrollCycleId: id } } } }
            : { employeeId: { in: [] } },
          select: { employee: { select: { id: true, code: true, fullName: true, department: { select: { id: true, name: true } }, jobTitle: { select: { name: true } } } } },
          orderBy: { employee: { code: "asc" } }
        },
        items: {
          where: access,
          orderBy: [{ employee: { code: "asc" } }, { id: "asc" }],
          select: {
            id: true, grossAmount: true, netAmount: true, amountsCipher: true, importedDataCipher: true,
            calculationCipher: true, fieldNotesCipher: true, currency: true, updatedAt: true,
            employee: { select: {
              id: true, code: true, fullName: true,
              department: { select: { id: true, name: true, businessUnit: true, businessUnitItem: { select: { name: true } } } },
              position: { select: { id: true, name: true } },
              jobTitle: { select: { id: true, name: true } }
            } }
          }
        }
      }
    });
    if (!cycle) throw new NotFoundException("Không tìm thấy kỳ lương.");
    return { ...cycle, scope: scope.level };
  }

  private auditItems(user: AuthenticatedUser, id: string, action: "view" | "export", scope: string, itemCount: number) {
    return this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        action: `payroll_cycle.items.${action}`, entityType: "PayrollCycle", entityId: id,
        afterValue: { scope, itemCount }
      }
    });
  }

  // The chosen board's figures while it is still open. Read before the transaction because a board is slow to calculate.
  private async openAttendance(user: AuthenticatedUser, input: CreatePayrollCycleDto) {
    const version = await this.prisma.payrollTemplateVersion.findUnique({
      where: { templateId_number: { templateId: input.templateId, number: input.templateVersion } }, select: { configuration: true }
    });
    const defaults = templateDefaults(version?.configuration);
    if (!version || (input.source ?? defaults?.source) !== "attendance") return undefined;
    const templateId = input.attendanceTemplateId === undefined ? defaults?.attendanceTemplateId : input.attendanceTemplateId;
    return templateId ? this.attendance.open(user, templateId, input.month) : undefined;
  }

  async create(user: AuthenticatedUser, input: CreatePayrollCycleDto) {
    const [year, month] = input.month.split("-").map(Number);
    const periodStart = new Date(Date.UTC(year, month - 1, 1));
    const periodEnd = new Date(Date.UTC(year, month, 0));
    const grantedScope = await this.scopes.resolve(user, [payrollManage]);
    const openAttendance = await this.openAttendance(user, input);

    try {
      return await this.prisma.$transaction(async (tx) => {
        // A shared row lock keeps the chosen version active until the cycle and its audit are committed.
        const [template] = await tx.$queryRaw<{ currentVersion: number; archivedAt: Date | null }[]>`
          SELECT "currentVersion", "archivedAt" FROM "PayrollTemplate"
          WHERE "id" = ${input.templateId} FOR SHARE
        `;
        if (!template) throw new NotFoundException("Không tìm thấy mẫu bảng lương.");
        if (template.archivedAt) throw new ConflictException("Mẫu bảng lương đã ngừng sử dụng.");
        if (template.currentVersion !== input.templateVersion) {
          throw new ConflictException("Mẫu đã có phiên bản mới. Hãy tải lại danh sách và chọn lại mẫu.");
        }
        const pinned = await tx.payrollTemplateVersion.findUniqueOrThrow({
          where: { templateId_number: { templateId: input.templateId, number: input.templateVersion } },
          select: { name: true, columns: true, configuration: true }
        });
        const defaults = templateDefaults(pinned.configuration);
        const fromAttendance = (input.source ?? defaults?.source) === "attendance";
        const scoped = fromAttendance || input.departmentIds !== undefined || input.positionIds !== undefined;
        const scope = scoped ? grantedScope : null;
        const departmentIds = input.departmentIds ?? (fromAttendance ? defaults?.departmentIds : undefined) ?? [];
        const positionIds = input.positionIds ?? (fromAttendance ? defaults?.positionIds : undefined) ?? [];
        let application: Application | undefined;
        let employeeIds: string[] = [];
        let lockedAttendanceAt: Date | undefined;
        const attendanceTemplateId=fromAttendance?(input.attendanceTemplateId===undefined?defaults?.attendanceTemplateId:input.attendanceTemplateId):null;
        const attendanceTemplate=attendanceTemplateId?await capturePayrollTemplateSource(tx,this.scopes,user,attendanceTemplateId,input.month,this.pii,openAttendance):undefined;
        const sourceFrom=attendanceTemplate?new Date(attendanceTemplate.from):periodStart,sourceTo=attendanceTemplate?new Date(attendanceTemplate.to):periodEnd;
        if(attendanceTemplate?.lockedAt)lockedAttendanceAt=new Date(attendanceTemplate.lockedAt);
        if (fromAttendance&&!attendanceTemplate) {
          const [period] = await tx.$queryRaw<{ lockedAt: Date | null }[]>`
            SELECT "lockedAt" FROM "AttendancePeriod" WHERE "month" = ${input.month} AND "status" = 'locked' FOR SHARE
          `;
          lockedAttendanceAt = period?.lockedAt ?? undefined;
        }
        if (scope) {
          const options = await this.getScopeOptions(tx, scope);
          const departments = options.departments.filter(({ id }) => departmentIds.includes(id));
          const positions = options.positions.filter(({ id }) => positionIds.includes(id));
          if (departments.length !== departmentIds.length || positions.length !== positionIds.length) {
            throw new BadRequestException("Phòng ban hoặc vị trí nằm ngoài phạm vi quản lý lương.");
          }
          // A chosen department brings the departments under it, like on 1Office.
          const tree = departmentIds.length ? await tx.department.findMany({ select: { id: true, parentId: true } }) : [];
          const branchIds = [...new Set(departmentIds.flatMap((id) => descendantsOf(id, tree)))];
          application = {
            departments: departments.map(({ name }) => name),
            positions: positions.map(({ name }) => name),
            restricted: scope.level !== "company",
            // AT-49: which departments the cycle is filtered to (concurrent salary).
            departmentIds: branchIds, positionIds,
            ...(fromAttendance && { source: "attendance" as const })
          };
          const { includeSecondaryEmployees } = await readPayrollSettings(tx);
          const department = branchIds.length ? { departmentId: { in: branchIds } } : null;
          const eligibleDepartments: Prisma.EmployeeWhereInput = !department ? {} : includeSecondaryEmployees ? { OR: [
            department,
            { payrollSecondaryAssignments: { some: { ...department, startsOn: { lte: sourceTo },
              OR: [{ endsOn: null }, { endsOn: { gte: sourceFrom } }] } } }
          ] } : department;
          const employees = await tx.employee.findMany({
            where: { AND: [
              this.scopes.employeeWhere(scope),
              employedDuringPayroll(sourceFrom, sourceTo),
              eligibleDepartments,
              ...(attendanceTemplate?[{id:{in:[...new Set(attendanceTemplate.rows.map(row=>row.employeeId))]}}]:fromAttendance ? [{ attendanceDays: { some: { workDate: { gte: periodStart, lte: periodEnd } } } }] : []),
              ...(positionIds.length ? [{ positionId: { in: positionIds } }] : [])
            ] },
            select: { id: true }
          });
          employeeIds = employees.map(({ id }) => id);
          if(attendanceTemplate)application.attendanceTemplate={...attendanceTemplate,rows:attendanceTemplate.rows.filter(row=>employeeIds.includes(row.employeeId))};
          if (fromAttendance && !employeeIds.length) throw new BadRequestException("Bảng công không có nhân sự phù hợp.");
        }
        const cycle = await tx.payrollCycle.create({
          data: {
            name: `${pinned.name} - Tháng ${String(month).padStart(2, "0")}/${year}`,
            templateId: input.templateId, templateVersion: input.templateVersion, periodStart, periodEnd,
            application, lockedAttendanceAt,
            ...(defaults && {
              configurationKeyword: defaults.keyword, showPayslip: defaults.showPayslip,
              configuration: { payDate: null, description: defaults.description,
                managerIds: defaults.managerIds, followerIds: defaults.followerIds, columns: [], payrollMethod: defaults.payrollMethod ?? "day_work",
                linkSummary: defaults.linkSummary ?? true,
                ...(defaults.viewerRules && { viewerRules: defaults.viewerRules.map(rule => ({ scope: rule.scope,
                  subjects: rule.subjects.map(subject => ({ type: subject.type, id: subject.id })) })) }) }
            }),
            calculationOutputs: templateOutputColumns(pinned.columns as unknown as PayrollPreviewColumnDto[]),
            ...(employeeIds.length ? { members: { createMany: { data: employeeIds.map((employeeId) => ({ employeeId })) } } } : {})
          },
          select: summary
        });
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId: user.account?.employeeId, actorAccountId: user.account?.id,
            action: "payroll_cycle.create", entityType: "PayrollCycle", entityId: cycle.id,
            afterValue: {
              templateId: input.templateId, templateVersion: input.templateVersion, month: input.month,
              ...(application ? { departmentIds, positionIds, employeeCount: employeeIds.length, source: application.source ?? "manual",...(attendanceTemplate?{attendanceTemplateId:attendanceTemplate.templateId,attendanceMonth:attendanceTemplate.month,attendanceLockedAt:attendanceTemplate.lockedAt,attendanceFrom:attendanceTemplate.from,attendanceTo:attendanceTemplate.to}:{}) } : {})
            }
          }
        });
        return cycle;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Mẫu này đã có kỳ lương trong tháng đã chọn.");
      }
      throw error;
    }
  }
}
