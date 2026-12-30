import {payrollTemplateSource} from "./payroll-attendance-template-source";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { columnDisplay, type CycleConfiguration, type PayrollCycleConfigurationDto } from "./payroll-cycle-configuration";
import type { AddPayrollMembersDto } from "./payroll-cycle-mutations.dto";
import { coversPayrollCycle, employedDuringPayroll } from "./payroll-cycle-scope";
import { openPayrollCalculation, openPayrollImportData, payrollAmounts, sealPayrollImport } from "./payroll-money";
import { lockPayrollSettings, readPayrollSettings, readPayrollUnlockDays } from "./payroll-settings";
import { PayrollCycleApprovalService } from "./payroll-cycle-approval.service";
import type { Notice } from "../approvals/engine/approval-engine.service";
import { checkPayrollLockRules } from "./payroll-lock-rules";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";
import type { ImportColumn } from "./payroll-workbook";
import { payrollViewerDescriptions } from "./payroll-viewer-descriptions";

const manage = ["permission.payroll.manage"];
const memberHistoryActions = ["payroll_cycle.members.add", "payroll_cycle.members.remove"];
const activityActions = [
  "payroll_cycle.create", "payroll_cycle.rename", "payroll_cycle.configuration.update", "payroll_cycle.lock", "payroll_cycle.unlock",
  "payroll_cycle.submit", "payroll_cycle.approve", "payroll_cycle.return", "payroll_cycle.publish",
  "payroll_cycle.calculate", "payroll_cycle.recalculate", ...memberHistoryActions,
  "payroll_cycle.item.create", "payroll_cycle.item.update", "payroll_cycle.fields.import", "payroll_cycle.notes.import", "payroll_cycle.dataset.import",
  "payroll_cycle.attachment.add"
];
const memberSelect = {
  id: true, code: true, fullName: true,
  department: { select: { name: true } }, position: { select: { name: true } }
} satisfies Prisma.EmployeeSelect;
const configurationSelect = {
  id: true, name: true, updatedAt: true, status: true, importedKeyword: true,
  configurationKeyword: true, showPayslip: true, configuration: true, importedColumns: true,
  pinnedTemplate: { select: { columns: true, template: { select: { code: true } } } }
} satisfies Prisma.PayrollCycleSelect;
const personSelect = { id: true, fullName: true, code: true } satisfies Prisma.EmployeeSelect;

function configurationColumns(cycle: Prisma.PayrollCycleGetPayload<{ select: typeof configurationSelect }>) {
  return [
    ...((cycle.pinnedTemplate?.columns ?? []) as unknown as PayrollPreviewColumnDto[]),
    ...((cycle.importedColumns ?? []) as unknown as ImportColumn[])
  ];
}

function availableForCycle(id: string) {
  return { payrollCycleMemberships: { none: { payrollCycleId: id } }, payrollItems: { none: { payrollCycleId: id } } } satisfies Prisma.EmployeeWhereInput;
}

@Injectable()
export class PayrollCycleMutationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly audit: AuditService,
    private readonly pii: PiiCipherService,
    private readonly approval: PayrollCycleApprovalService
  ) {}

  async history(user: AuthenticatedUser, id: string, membersOnly: boolean, before?: string) {
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      await this.checkWholeCycle(tx, id, scope);
      const where = { entityType: "PayrollCycle", entityId: id,
        action: { in: membersOnly ? memberHistoryActions : activityActions } };
      const cursor = before ? await tx.auditLog.findFirst({ where: { ...where, id: before }, select: { id: true } }) : null;
      if (before && !cursor) throw new BadRequestException("Mốc lịch sử không hợp lệ.");
      const page = await tx.auditLog.findMany({
        where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 51,
        ...(cursor && { cursor, skip: 1 }),
        select: { id: true, createdAt: true, action: true, afterValue: true,
          employee: { select: { fullName: true } }, actorAccount: { select: { displayName: true } } }
      });
      const entries = page.slice(0, 50).map(({ id, createdAt, action, afterValue, employee, actorAccount }) => {
        const value = afterValue && typeof afterValue === "object" && !Array.isArray(afterValue) ? afterValue.count : null;
        return { id, createdAt, action, actor: employee?.fullName ?? actorAccount?.displayName ?? null,
          count: typeof value === "number" ? value : null };
      });
      return { entries, next: page.length > 50 ? entries.at(-1)!.id : null };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  async changeLock(user: AuthenticatedUser, id: string, desired: "locked" | "draft", reason?: string) {
    const scope = await this.scopes.resolve(user, manage);
    const result = await this.prisma.$transaction(async (tx) => {
      const status = await this.lockRow(tx, id);
      await this.checkWholeCycle(tx, id, scope);
      let notices: Notice[] = [];
      if (status === desired || (desired === "locked" && ["reviewing", "approved"].includes(status))) return { id, status, notices };
      if (status !== (desired === "locked" ? "draft" : "locked")) throw new ConflictException("Trạng thái bảng lương đã thay đổi.");
      let warnings: Prisma.InputJsonObject = {};
      if (desired === "locked") {
        const calculation = await tx.payrollCalculationRun.findFirst({ where: { payrollCycleId: id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { status: true } });
        if (calculation && calculation.status !== "completed") throw new ConflictException("Cần hoàn tất lượt tính lương và xử lý hết lỗi trước khi chốt.");
        const [members, items] = await Promise.all([
          tx.payrollCycleMember.findMany({ where: { payrollCycleId: id }, select: { employeeId: true } }),
          tx.payrollItem.findMany({ where: { payrollCycleId: id }, select: { employeeId: true, calculationCipher: true } })
        ]);
        const finished = new Set(items.map(({ employeeId }) => employeeId));
        if (!items.length || members.some(({ employeeId }) => !finished.has(employeeId))) {
          throw new ConflictException("Cần có kết quả lương cho toàn bộ nhân sự trước khi chốt.");
        }
        if (items.some(({ calculationCipher }) => openPayrollCalculation(this.pii, calculationCipher)?.problems?.length)) {
          throw new ConflictException("Còn công thức lương bị lỗi. Xem biểu tượng cảnh báo cạnh tên bảng lương rồi tính lại trước khi chốt.");
        }
        warnings = await checkPayrollLockRules(tx, this.pii, id, reason);
      } else {
        const unlockDays = await readPayrollUnlockDays(tx);
        if (unlockDays !== null) {
          const locked = await tx.auditLog.findFirst({ where: { entityType: "PayrollCycle", entityId: id, action: "payroll_cycle.lock" },
            orderBy: { createdAt: "desc" }, select: { createdAt: true } });
          if (unlockDays === 0 || (locked && Date.now() >= locked.createdAt.getTime() + unlockDays * 86_400_000)) {
            throw new ConflictException("Bảng lương đã quá thời hạn cho phép bỏ chốt.");
          }
        }
      }
      const cycle = await tx.payrollCycle.update({ where: { id }, data: { status: desired, lockedAt: desired === "locked" ? new Date() : null },
        select: { approvalRequestId: true } });
      let current: string = desired;
      if (desired === "locked") {
        await lockPayrollSettings(tx);
        const settings = await readPayrollSettings(tx);
        if (settings.useApprovalWorkflow || cycle.approvalRequestId) {
          const started = await this.approval.start(tx, id, user);
          current = started.status;
          notices = started.notices;
        }
      }
      await this.writeAudit(tx, user, id, desired === "locked" ? "lock" : "unlock", { status: current, ...warnings });
      return { id, status: current, notices };
    });
    if (result.notices.length) await this.approval.dispatch(result.notices, user);
    return { id, status: result.status };
  }

  async rename(user: AuthenticatedUser, id: string, newName: string) {
    const name = newName.trim();
    if (!name) throw new BadRequestException("Nhập tên bảng lương.");
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      if (await this.lockRow(tx, id) !== "draft") throw new ConflictException("Chỉ sửa được bảng lương chưa chốt.");
      await this.checkWholeCycle(tx, id, scope);
      await tx.payrollCycle.update({ where: { id }, data: { name } });
      await this.writeAudit(tx, user, id, "rename", { fields: ["name"] });
      return { id, name };
    });
  }

  async configuration(user: AuthenticatedUser, id: string) {
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      await this.checkWholeCycle(tx, id, scope);
      const cycle = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: configurationSelect });
      const settings = cycle.configuration as CycleConfiguration | null;
      const managerIds = settings?.managerIds ?? [];
      const followerIds = settings?.followerIds ?? [];
      const people = managerIds.length || followerIds.length ? await tx.employee.findMany({
        where: { id: { in: [...new Set([...managerIds, ...followerIds])] } }, select: personSelect
      }) : [];
      return {
        name: cycle.name, revision: cycle.updatedAt, status: cycle.status, showPayslip: cycle.showPayslip,
        keyword: cycle.configurationKeyword ?? cycle.importedKeyword ?? cycle.pinnedTemplate?.template.code ?? "",
        payDate: settings?.payDate ?? null, description: settings?.description ?? "", managerIds, followerIds, people,
        viewerDescriptions: await payrollViewerDescriptions(tx, settings?.viewerRules ?? []),
        linkSummary: settings?.linkSummary !== false,
        columns: columnDisplay(configurationColumns(cycle), settings)
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  }

  async configurationPeople(user: AuthenticatedUser, id: string, query: string | undefined) {
    const scope = await this.scopes.resolve(user, manage);
    await this.checkWholeCycle(this.prisma, id, scope);
    const q = query?.trim();
    return this.prisma.employee.findMany({
      where: { AND: [this.scopes.employeeWhere(scope), { status: { not: "resigned" } },
        ...(q ? [{ OR: [{ code: { contains: q, mode: "insensitive" as const } },
          { fullName: { contains: q, mode: "insensitive" as const } }] }] : [])] },
      select: personSelect, orderBy: [{ fullName: "asc" }, { id: "asc" }], take: 30
    });
  }

  async updateConfiguration(user: AuthenticatedUser, id: string, input: PayrollCycleConfigurationDto) {
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      if (await this.lockRow(tx, id) !== "draft") throw new ConflictException("Chỉ sửa được bảng lương chưa chốt.");
      await this.checkWholeCycle(tx, id, scope);
      const cycle = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: configurationSelect });
      if (cycle.updatedAt.toISOString() !== input.expectedRevision) {
        throw new ConflictException("Bảng lương vừa thay đổi. Hãy tải lại trang trước khi cập nhật.");
      }
      const previous = cycle.configuration as CycleConfiguration | null;
      const assigned = new Set([...(previous?.managerIds ?? []), ...(previous?.followerIds ?? [])]);
      const added = [...new Set([...input.managerIds, ...input.followerIds])].filter((employeeId) => !assigned.has(employeeId));
      if (added.length && await tx.employee.count({ where: { AND: [
        this.scopes.employeeWhere(scope), { id: { in: added }, status: { not: "resigned" } }
      ] } }) !== added.length) throw new BadRequestException("Có nhân sự ngoài phạm vi quản lý hoặc đã nghỉ việc.");
      const fields = new Map(configurationColumns(cycle).map((column) => [column.key, column]));
      if (input.columns.some(({ key }) => !fields.has(key))) throw new BadRequestException("Có cột không còn trong bảng lương.");
      const configuration = {
        ...(previous?.linkSummary !== undefined && { linkSummary: previous.linkSummary }),
        ...(previous?.payrollMethod && { payrollMethod: previous.payrollMethod }),
        ...(previous?.viewerRules && { viewerRules: previous.viewerRules.map(rule => ({ scope: rule.scope,
          subjects: rule.subjects.map(subject => ({ type: subject.type, id: subject.id })) })) }),
        payDate: input.payDate, description: input.description.trim(), managerIds: input.managerIds, followerIds: input.followerIds,
        columns: input.columns.map(({ key, label, showOnPayslip }) => ({
          key, label: label.trim(), showOnPayslip: Boolean("source" in fields.get(key)! && showOnPayslip)
        }))
      } satisfies CycleConfiguration;
      await tx.payrollCycle.update({ where: { id }, data: {
        name: input.name.trim(), configurationKeyword: input.keyword, showPayslip: input.showPayslip, configuration
      } });
      await this.writeAudit(tx, user, id, "configuration.update", {
        fields: ["name", "keyword", "payDate", "description", "managerIds", "followerIds", "showPayslip", "columns"]
      });
      return { id };
    });
  }

  async deleteCycle(user: AuthenticatedUser, id: string) {
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      if (await this.lockRow(tx, id) !== "draft") throw new ConflictException("Chỉ xóa được bảng lương chưa chốt.");
      await this.checkWholeCycle(tx, id, scope);
      await tx.payrollCycle.update({ where: { id }, data: { deletedAt: new Date(), importFingerprint: null } });
      await this.writeAudit(tx, user, id, "delete", { archived: true });
      return { id };
    });
  }

  async updateItem(user: AuthenticatedUser, id: string, net: string) {
    const scope = await this.scopes.resolve(user, manage);
    const access = this.scopes.viaEmployee(scope);
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.payrollItem.findFirst({ where: { id, ...access }, select: { payrollCycleId: true } });
      if (!existing) throw new NotFoundException("Không tìm thấy dòng lương trong phạm vi quản lý.");
      if (await this.lockRow(tx, existing.payrollCycleId) !== "draft") throw new ConflictException("Chỉ sửa được dòng lương khi kỳ chưa chốt.");
      const item = await tx.payrollItem.findFirst({ where: { id, ...access } });
      if (!item) throw new NotFoundException("Không tìm thấy dòng lương trong phạm vi quản lý.");
      if (item.calculationCipher) throw new ConflictException("Tính lại từ đầu vào để cập nhật kết quả của dòng này.");
      const { gross } = payrollAmounts(this.pii, item);
      await tx.payrollItem.update({
        where: { id },
        data: {
          grossAmount: null,
          netAmount: null,
          ...sealPayrollImport(this.pii, { gross: gross?.toFixed() ?? null, net }, openPayrollImportData(this.pii, item.importedDataCipher))
        }
      });
      await this.writeAudit(tx, user, item.payrollCycleId, "item.update", { itemId: id, fields: ["net"] });
      return { id };
    });
  }

  async memberOptions(user: AuthenticatedUser, id: string, query: string | undefined) {
    const scope = await this.scopes.resolve(user, manage);
    const period = await this.prisma.payrollCycle.findUnique({ where: { id, deletedAt: null }, select: { status: true, periodStart: true, periodEnd: true,application:true } });
    if (!period) throw new NotFoundException("Không tìm thấy kỳ lương.");
    if (period.status !== "draft") throw new ConflictException("Chỉ thêm được nhân sự khi kỳ chưa chốt.");
    await this.checkWholeCycle(this.prisma, id, scope);
    const source=payrollTemplateSource(period.application);
    const text = query?.trim();
    return this.prisma.employee.findMany({
      where: { AND: [
        this.scopes.employeeWhere(scope), employedDuringPayroll(source?new Date(source.from):period.periodStart,source?new Date(source.to):period.periodEnd), availableForCycle(id),
        ...(source?[{id:{in:[...new Set(source.rows.map(row=>row.employeeId))]}}]:[]),
        ...(text ? [{ OR: [{ code: { contains: text, mode: "insensitive" as const } }, { fullName: { contains: text, mode: "insensitive" as const } }] }] : [])
      ] },
      select: memberSelect, orderBy: [{ code: "asc" }, { id: "asc" }], take: 50
    });
  }

  async addMembers(user: AuthenticatedUser, id: string, input: AddPayrollMembersDto) {
    const { mode, match } = input;
    const employeeIds = input.employeeIds ?? [];
    const departmentIds = input.departmentIds ?? [];
    const positionIds = input.positionIds ?? [];
    if (mode === "employees" ? !employeeIds.length || departmentIds.length || positionIds.length
      : !!employeeIds.length || (!departmentIds.length && !positionIds.length)) {
      throw new BadRequestException("Chọn nhân sự hoặc ít nhất một điều kiện lọc.");
    }
    const filters: Prisma.EmployeeWhereInput[] = [
      ...(departmentIds.length ? [{ departmentId: { in: departmentIds } }] : []),
      ...(positionIds.length ? [{ positionId: { in: positionIds } }] : [])
    ];
    const criteria = mode === "employees" ? { id: { in: employeeIds } } : match === "any" ? { OR: filters } : { AND: filters };
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      if (await this.lockRow(tx, id) !== "draft") throw new ConflictException("Chỉ thêm được nhân sự khi kỳ chưa chốt.");
      await this.checkWholeCycle(tx, id, scope);
      const period = await tx.payrollCycle.findUniqueOrThrow({ where: { id }, select: { periodStart: true, periodEnd: true, application: true } });
      const source=payrollTemplateSource(period.application);
      const employees = await tx.employee.findMany({
        where: { AND: [
          this.scopes.employeeWhere(scope), criteria, employedDuringPayroll(source?new Date(source.from):period.periodStart,source?new Date(source.to):period.periodEnd), availableForCycle(id),
          ...(source?[{id:{in:[...new Set(source.rows.map(row=>row.employeeId))]}}]:[])
        ] },
        select: memberSelect, take: 501
      });
      if (!employees.length) throw new ConflictException("Không có nhân sự mới phù hợp với kỳ lương.");
      if (employees.length > 500) throw new BadRequestException("Chọn tối đa 500 nhân sự mỗi lần.");
      if (mode === "employees" && employees.length !== employeeIds.length) {
        throw new ConflictException("Một số nhân sự đã có trong kỳ hoặc không còn phù hợp. Hãy tải lại lựa chọn.");
      }
      await tx.payrollCycleMember.createMany({ data: employees.map((employee) => ({ payrollCycleId: id, employeeId: employee.id })) });
      const application = period.application as { departments: string[]; positions: string[]; restricted: boolean } | null;
      if (application && (application.departments.length || application.positions.length)) {
        const merge = (previous: string[], added: string[]) => previous.length
          ? [...new Set([...previous, ...added])].sort((left, right) => left.localeCompare(right, "vi")) : previous;
        await tx.payrollCycle.update({ where: { id }, data: {
          application: {
            ...application,
            departments: merge(application.departments, employees.map(({ department }) => department.name)),
            positions: merge(application.positions, employees.flatMap(({ position }) => position ? [position.name] : []))
          }
        } });
      }
      await this.writeAudit(tx, user, id, "members.add", { count: employees.length, mode });
      return { id, added: employees.length };
    });
  }

  async removeMembers(user: AuthenticatedUser, id: string, employeeIds: string[]) {
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      if (await this.lockRow(tx, id) !== "draft") throw new ConflictException("Chỉ xóa được dòng khi bảng lương chưa chốt.");
      const where = { payrollCycleId: id, employeeId: { in: employeeIds }, ...this.scopes.viaEmployee(scope) };
      const [members, items] = await Promise.all([
        tx.payrollCycleMember.findMany({ where, select: { employeeId: true } }),
        tx.payrollItem.findMany({ where, select: { employeeId: true } })
      ]);
      const found = new Set([...members, ...items].map(({ employeeId }) => employeeId));
      if (found.size !== employeeIds.length) {
        throw new ConflictException("Một số dòng đã thay đổi hoặc ngoài phạm vi quản lý. Hãy tải lại bảng lương.");
      }
      await tx.payrollPiecework.deleteMany({ where: { cycleId: id, employeeId: { in: employeeIds } } });
      const results = await tx.payrollItem.deleteMany({ where });
      const pending = await tx.payrollCycleMember.deleteMany({ where });
      if (results.count !== items.length || pending.count !== members.length) {
        throw new ConflictException("Danh sách nhân sự vừa thay đổi. Hãy tải lại bảng lương.");
      }
      await this.writeAudit(tx, user, id, "members.remove", { employeeIds, count: found.size, results: results.count });
      return { id, removed: found.size };
    });
  }

  async createMemberResult(user: AuthenticatedUser, id: string, employeeId: string, net: string) {
    const scope = await this.scopes.resolve(user, manage);
    return this.prisma.$transaction(async (tx) => {
      if (await this.lockRow(tx, id) !== "draft") throw new ConflictException("Chỉ nhập được dòng lương khi kỳ chưa chốt.");
      const member = await tx.payrollCycleMember.findFirst({
        where: { payrollCycleId: id, employeeId, ...this.scopes.viaEmployee(scope) }, select: { employeeId: true }
      });
      if (!member) throw new NotFoundException("Không tìm thấy nhân sự thuộc kỳ và phạm vi quản lý.");
      const existing = await tx.payrollItem.findUnique({
        where: { payrollCycleId_employeeId: { payrollCycleId: id, employeeId } }, select: { id: true }
      });
      if (existing) throw new ConflictException("Nhân sự đã có dòng lương. Hãy tải lại bảng lương để sửa.");
      if (await tx.payrollPiecework.findFirst({ where: { cycleId: id, employeeId }, select: { id: true } })) {
        throw new ConflictException("Dùng công thức để tính dòng có sản lượng.");
      }
      const row = await tx.payrollItem.create({
        data: { payrollCycleId: id, employeeId, payload: {}, ...sealPayrollImport(this.pii, { gross: null, net }, {}) },
        select: { id: true }
      });
      await this.writeAudit(tx, user, id, "item.create", { itemId: row.id, fields: ["net"] });
      return row;
    });
  }

  private async lockRow(tx: Prisma.TransactionClient, id: string) {
    const [cycle] = await tx.$queryRaw<{ status: string }[]>`SELECT "status" FROM "PayrollCycle" WHERE "id" = ${id} AND "deletedAt" IS NULL FOR UPDATE`;
    if (!cycle) throw new NotFoundException("Không tìm thấy kỳ lương.");
    return cycle.status;
  }

  private async checkWholeCycle(tx: Prisma.TransactionClient, id: string, scope: ResolvedScope) {
    if (!(await coversPayrollCycle(tx, id, scope, this.scopes))) {
      throw new ForbiddenException("Cần quyền quản lý toàn bộ nhân sự của kỳ.");
    }
  }

  private writeAudit(tx: Prisma.TransactionClient, user: AuthenticatedUser, id: string, action: string, afterValue: Prisma.InputJsonObject) {
    return tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        action: `payroll_cycle.${action}`, entityType: "PayrollCycle", entityId: id, afterValue
      }
    });
  }
}
