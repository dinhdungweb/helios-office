import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type EmployeeReward } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_DIRECTORY_KEYS, EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import type { CreateEmployeeRewardDto } from "./employee-rewards.dto";

const amountField = { table: "EmployeeReward", column: "amount" };
const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

@Injectable()
export class EmployeeRewardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly salary: SalaryProfilesService,
    private readonly pii: PiiCipherService,
    private readonly audit: AuditService
  ) {}

  async list(user: AuthenticatedUser, employeeId: string) {
    const employee = await this.employee(employeeId);
    const own = user.account?.employeeId === employeeId;
    if (!own && !(await this.inScope(user, EMPLOYEE_DIRECTORY_KEYS, employee))) {
      throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    }
    const rows: PromiseLike<EmployeeReward[]> = this.prisma.employeeReward.findMany({
      where: { employeeId }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }, { id: "desc" }]
    });
    const [canAdd, salary, entries] = await Promise.all([
      this.inScope(user, EMPLOYEE_MANAGE_KEYS, employee),
      this.salary.access(user, employeeId),
      rows
    ]);
    if (!own && salary.canView && entries.some((row) => row.amount)) {
      await this.prisma.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId, action: "employee.reward.view_amount", entityType: "Employee", entityId: employeeId
      } });
    }
    return {
      permissions: { canAdd, canViewAmount: salary.canView, canSetAmount: canAdd && salary.canManage },
      entries: entries.map(({ id, decisionNumber, decisionDate, effectiveDate, issuingAuthority, form, reason, amount, payment }) => ({
        id, decisionNumber, decisionDate: decisionDate.toISOString().slice(0, 10),
        effectiveDate: effectiveDate.toISOString().slice(0, 10), issuingAuthority, form, reason,
        amount: salary.canView && amount ? this.pii.decryptAmount(amount, amountField) : null,
        payment: salary.canView ? payment : null
      }))
    };
  }

  async create(user: AuthenticatedUser, employeeId: string, dto: CreateEmployeeRewardDto) {
    const employee = await this.employee(employeeId);
    if (!(await this.inScope(user, EMPLOYEE_MANAGE_KEYS, employee))) {
      throw new ForbiddenException("Cần quyền quản lý hồ sơ trong phạm vi.");
    }
    const hasAmount = dto.amount != null;
    if (hasAmount && !(await this.salary.access(user, employeeId)).canManage) {
      throw new ForbiddenException("Cần quyền quản lý lương để nhập tiền thưởng.");
    }
    if (hasAmount !== (dto.payment != null)) {
      throw new BadRequestException("Nhập cả tiền thưởng và kiểu thanh toán.");
    }
    const decisionNumber = dto.decisionNumber.toUpperCase();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const reward = await tx.employeeReward.create({
          data: {
            employeeId, decisionNumber, decisionDate: day(dto.decisionDate), effectiveDate: day(dto.effectiveDate),
            issuingAuthority: dto.issuingAuthority?.trim() || null, form: dto.form, reason: dto.reason?.trim() || null,
            amount: dto.amount == null ? null : this.pii.encryptAmount(dto.amount, amountField), payment: dto.payment ?? null
          },
          select: { id: true }
        });
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorId: user.account?.employeeId, action: "employee.reward.create",
          entityType: "Employee", entityId: employeeId, afterValue: { rewardId: reward.id, decisionNumber, effectiveDate: dto.effectiveDate, form: dto.form }
        } });
        return reward;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Hồ sơ đã có khen thưởng với số quyết định này.");
      }
      throw error;
    }
  }

  private async employee(id: string) {
    const employee = await this.prisma.employee.findUnique({ where: { id }, select: { id: true, departmentId: true } });
    if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    return employee;
  }

  private async inScope(user: AuthenticatedUser, keys: readonly string[], employee: { id: string; departmentId: string }) {
    const account = user.account;
    if (!account) return false;
    if (account.adminRole === "system_admin") return true;
    if (!(await this.dataScope.grantsFor(account.id, keys)).length) return false;
    const scope = await this.dataScope.resolve(user, keys);
    return scope.level === "company" || scope.departmentIds.includes(employee.departmentId) || scope.employeeIds.includes(employee.id);
  }
}
