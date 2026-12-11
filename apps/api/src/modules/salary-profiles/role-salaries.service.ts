import { BadRequestException, ForbiddenException, Injectable } from "@nestjs/common";
import { JobCatalogStatus, type Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PiiCipherService, type PiiField } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { RoleSalaryKind, SaveRoleSalariesDto } from "./role-salaries.dto";
import { overlappingPeriod, roleSalaryAt } from "./role-salaries";
import { SalaryProfilesService } from "./salary-profiles.service";

const LINE_AMOUNT: PiiField = { table: "EmployeeRoleSalaryLine", column: "amount" };
const KIND_LABEL: Record<RoleSalaryKind, string> = { mobile: "lưu động", concurrent: "kiêm nhiệm" };
const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
const iso = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);

const include = {
  department: { select: { name: true } },
  position: { select: { name: true } },
  lines: { include: { component: { select: { name: true, kind: true, code: true } } } }
} satisfies Prisma.EmployeeRoleSalaryInclude;

// AT-54: "Lương lưu động" in the employee profile (AT-49 adds "concurrent"). Same access as the
// salary history: the employee and HR holding permission.salary.* over the employee's department.
@Injectable()
export class RoleSalariesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pii: PiiCipherService,
    private readonly salaries: SalaryProfilesService,
    private readonly audit: AuditService
  ) {}

  async list(user: AuthenticatedUser, employeeId: string, kind: RoleSalaryKind) {
    const access = await this.salaries.access(user, employeeId);
    if (!access.canView) throw new ForbiddenException("Không có quyền xem lương của nhân sự này.");
    const rows = await this.prisma.employeeRoleSalary.findMany({
      where: { employeeId, kind }, include, orderBy: [{ effectiveFrom: "asc" }, { createdAt: "asc" }]
    });
    if (!access.isSelf) await this.writeAudit(user, `role_salary.view`, employeeId, { kind });
    // Choices for the edit dialog (names only).
    const used = [...new Set(rows.flatMap((row) => row.lines.map((line) => line.componentId)))];
    // AT-49: concurrent salaries only for the departments the employee holds a concurrent role in.
    const concurrent = kind === "concurrent" ? await this.concurrentDepartmentIds(employeeId) : null;
    const [departments, positions, components] = access.canManage ? await Promise.all([
      this.prisma.department.findMany({
        where: concurrent ? { id: { in: concurrent } } : { status: "active" }, select: { id: true, name: true }, orderBy: { name: "asc" }
      }),
      this.prisma.jobPosition.findMany({ where: { status: JobCatalogStatus.active }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      // Active items, and archived ones still on the employee's rows.
      this.prisma.salaryComponent.findMany({
        where: { OR: [{ status: JobCatalogStatus.active }, { id: { in: used } }] },
        select: { id: true, name: true, kind: true }, orderBy: [{ kind: "desc" }, { name: "asc" }]
      })
    ]) : [[], [], []];
    return {
      permissions: access,
      // 1Office: "Nhân sự không có kiêm nhiệm" when there is no concurrent role.
      ...(concurrent && { hasConcurrentRole: concurrent.length > 0 }),
      options: { departments, positions, components },
      items: rows.map((row) => ({
        id: row.id,
        departmentId: row.departmentId,
        departmentName: row.department.name,
        positionId: row.positionId,
        positionName: row.position?.name ?? null,
        effectiveFrom: iso(row.effectiveFrom)!,
        effectiveTo: iso(row.effectiveTo),
        note: row.note,
        lines: row.lines.map((line) => ({
          componentId: line.componentId, name: line.component.name, kind: line.component.kind,
          amount: this.pii.decryptAmount(line.amount, LINE_AMOUNT)
        }))
      }))
    };
  }

  // Replaces the employee's rows of this kind with the dialog's content.
  async save(user: AuthenticatedUser, employeeId: string, kind: RoleSalaryKind, dto: SaveRoleSalariesDto) {
    const access = await this.salaries.access(user, employeeId);
    if (!access.canManage) throw new ForbiddenException(`Cần quyền quản lý lương trong phạm vi để cập nhật lương ${KIND_LABEL[kind]}.`);
    const items = dto.items.map((item) => ({
      ...item, positionId: item.positionId || null, effectiveTo: item.effectiveTo || null, note: item.note?.trim() || null
    }));
    for (const item of items) {
      if (item.effectiveTo !== null && item.effectiveTo < item.effectiveFrom) throw new BadRequestException("Đến ngày phải sau hoặc bằng Từ ngày.");
      for (const line of item.lines) if (!Number.isSafeInteger(line.amount) || line.amount < 0) throw new BadRequestException("Số tiền phải là số nguyên không âm.");
    }
    if (kind === "concurrent") {
      const allowed = new Set(await this.concurrentDepartmentIds(employeeId));
      if (items.some((item) => !allowed.has(item.departmentId))) throw new BadRequestException("Chỉ nhập lương kiêm nhiệm cho phòng ban nhân sự đang kiêm nhiệm.");
    }
    const clash = overlappingPeriod(items);
    if (clash) throw new BadRequestException(`Các giai đoạn lương ${KIND_LABEL[kind]} cùng phòng ban, vị trí bị trùng (từ ${clash[1].effectiveFrom}).`);

    return this.prisma.$transaction(async (tx) => {
      const departmentIds = [...new Set(items.map((item) => item.departmentId))];
      const positionIds = [...new Set(items.flatMap((item) => item.positionId ? [item.positionId] : []))];
      const componentIds = [...new Set(items.flatMap((item) => item.lines.map((line) => line.componentId)))];
      const [departments, positions, components, used] = await Promise.all([
        tx.department.count({ where: { id: { in: departmentIds } } }),
        tx.jobPosition.count({ where: { id: { in: positionIds } } }),
        tx.salaryComponent.findMany({ where: { id: { in: componentIds } }, select: { id: true, name: true, status: true } }),
        tx.employeeRoleSalaryLine.findMany({ where: { roleSalary: { employeeId, kind } }, select: { componentId: true } })
      ]);
      if (departments !== departmentIds.length) throw new BadRequestException("Phòng ban không tồn tại.");
      if (positions !== positionIds.length) throw new BadRequestException("Vị trí không tồn tại.");
      const kept = new Set(used.map((line) => line.componentId));
      for (const id of componentIds) {
        const component = components.find((item) => item.id === id);
        if (!component) throw new BadRequestException("Khoản lương không tồn tại.");
        // An item already on the employee's rows may stay after it is archived.
        if (component.status !== JobCatalogStatus.active && !kept.has(id)) throw new BadRequestException(`Khoản "${component.name}" đã ngừng dùng.`);
      }
      const removed = await tx.employeeRoleSalary.deleteMany({ where: { employeeId, kind } });
      for (const item of items) {
        await tx.employeeRoleSalary.create({ data: {
          employeeId, kind, departmentId: item.departmentId, positionId: item.positionId,
          effectiveFrom: day(item.effectiveFrom), effectiveTo: item.effectiveTo ? day(item.effectiveTo) : null,
          note: item.note, createdById: user.account?.employeeId ?? null,
          lines: { create: item.lines.map((line) => ({ componentId: line.componentId, amount: this.pii.encryptAmount(line.amount, LINE_AMOUNT) })) }
        } });
      }
      // Amounts never reach the audit log.
      const summary = items.map((item) => ({ departmentId: item.departmentId, positionId: item.positionId, effectiveFrom: item.effectiveFrom,
        effectiveTo: item.effectiveTo, components: item.lines.map((line) => components.find((c) => c.id === line.componentId)!.name) }));
      await this.writeAudit(user, "role_salary.update", employeeId, { kind, removed: removed.count, items: summary }, tx);
      return { kind, count: items.length };
    });
  }

  // Payroll (AT-54): the mobile salary in force on a day — the salary items of the latest row covering
  // it, or 0 when none is set.
  async mobileSalaryAt(tx: Prisma.TransactionClient, employeeId: string, onDay: string) {
    const rows = await tx.employeeRoleSalary.findMany({
      where: { employeeId, kind: "mobile", effectiveFrom: { lte: day(onDay) } },
      select: { effectiveFrom: true, effectiveTo: true, lines: { where: { component: { kind: "salary" } }, select: { amount: true } } }
    });
    const row = roleSalaryAt(rows.map((item) => ({ ...item, effectiveFrom: iso(item.effectiveFrom)!, effectiveTo: iso(item.effectiveTo) })), onDay);
    return row ? row.lines.reduce((total, line) => total + BigInt(this.pii.decryptAmount(line.amount, LINE_AMOUNT)), BigInt(0)) : BigInt(0);
  }

  // Departments of the employee's concurrent roles (PayrollSecondaryAssignment), any period.
  private async concurrentDepartmentIds(employeeId: string) {
    const rows = await this.prisma.payrollSecondaryAssignment.findMany({ where: { employeeId }, select: { departmentId: true } });
    return [...new Set(rows.map((row) => row.departmentId))];
  }

  // Payroll (AT-49): the concurrent salary for a department in force on a day, or 0 when none is set.
  async concurrentSalaryAt(tx: Prisma.TransactionClient, employeeId: string, departmentIds: string[], onDay: string) {
    const rows = await tx.employeeRoleSalary.findMany({
      where: { employeeId, kind: "concurrent", departmentId: { in: departmentIds }, effectiveFrom: { lte: day(onDay) } },
      select: { effectiveFrom: true, effectiveTo: true, lines: { where: { component: { kind: "salary" } }, select: { amount: true } } }
    });
    const row = roleSalaryAt(rows.map((item) => ({ ...item, effectiveFrom: iso(item.effectiveFrom)!, effectiveTo: iso(item.effectiveTo) })), onDay);
    return row ? row.lines.reduce((total, line) => total + BigInt(this.pii.decryptAmount(line.amount, LINE_AMOUNT)), BigInt(0)) : BigInt(0);
  }

  private async writeAudit(user: AuthenticatedUser, action: string, employeeId: string, after: Prisma.InputJsonValue, tx: Prisma.TransactionClient = this.prisma) {
    await tx.auditLog.create({ data: {
      ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action, entityType: "Employee", entityId: employeeId, afterValue: after
    } });
  }
}
