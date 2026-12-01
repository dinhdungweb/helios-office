import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type EmployeeDiscipline } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import type { CreateEmployeeDisciplineDto } from "./employee-disciplines.dto";

const compensationField = { table: "EmployeeDiscipline", column: "compensation" };
const day = (value: string) => new Date(`${value}T00:00:00.000Z`);

@Injectable()
export class EmployeeDisciplinesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly salary: SalaryProfilesService,
    private readonly pii: PiiCipherService,
    private readonly audit: AuditService
  ) {}

  async list(user: AuthenticatedUser, employeeId: string) {
    const canAdd = await this.canManage(user, employeeId);
    const own = user.account?.employeeId === employeeId;
    if (!own && !canAdd) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");

    const rows: PromiseLike<EmployeeDiscipline[]> = this.prisma.employeeDiscipline.findMany({
      where: { employeeId }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }, { id: "desc" }]
    });
    const [salary, entries, penalties] = await Promise.all([
      this.salary.access(user, employeeId),
      rows,
      canAdd ? this.prisma.internalPenalty.findMany({
        where: { status: "active" }, select: { id: true, violation: true },
        orderBy: [{ violation: "asc" }, { id: "asc" }]
      }) : []
    ]);
    if (!own && salary.canView && entries.some((row) => row.compensation)) {
      await this.prisma.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId,
        action: "employee.discipline.view_compensation", entityType: "Employee", entityId: employeeId
      } });
    }
    return {
      permissions: { canAdd, canViewCompensation: salary.canView, canSetCompensation: canAdd && salary.canManage },
      penalties,
      entries: entries.map(({ id, penaltyName, decisionNumber, decisionDate, effectiveDate, issuingAuthority, reason, compensation, execution }) => ({
        id, penaltyName, decisionNumber, decisionDate: decisionDate.toISOString().slice(0, 10),
        effectiveDate: effectiveDate.toISOString().slice(0, 10), issuingAuthority, reason,
        compensation: salary.canView && compensation ? this.pii.decryptAmount(compensation, compensationField) : null,
        execution: salary.canView ? execution : null
      }))
    };
  }

  async create(user: AuthenticatedUser, employeeId: string, dto: CreateEmployeeDisciplineDto) {
    if (!(await this.canManage(user, employeeId))) throw new ForbiddenException("Cần quyền quản lý hồ sơ trong phạm vi.");

    const hasCompensation = dto.compensation != null;
    if (hasCompensation !== (dto.execution != null)) {
      throw new BadRequestException("Nhập cả mức bồi hoàn và hình thức thực thi.");
    }
    if (hasCompensation && !(await this.salary.access(user, employeeId)).canManage) {
      throw new ForbiddenException("Cần quyền quản lý lương để nhập mức bồi hoàn.");
    }
    const decisionNumber = dto.decisionNumber.toUpperCase();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const penalty = await tx.internalPenalty.findFirst({
          where: { id: dto.penaltyId, status: "active" }, select: { id: true, violation: true }
        });
        if (!penalty) throw new BadRequestException("Hình thức kỷ luật không còn hoạt động. Hãy chọn lại.");

        const record = await tx.employeeDiscipline.create({
          data: {
            employeeId, penaltyId: penalty.id, penaltyName: penalty.violation, decisionNumber,
            decisionDate: day(dto.decisionDate), effectiveDate: day(dto.effectiveDate),
            issuingAuthority: dto.issuingAuthority?.trim() || null, reason: dto.reason?.trim() || null,
            compensation: dto.compensation == null ? null : this.pii.encryptAmount(dto.compensation, compensationField),
            execution: dto.execution ?? null
          },
          select: { id: true }
        });
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorId: user.account?.employeeId, action: "employee.discipline.create",
          entityType: "Employee", entityId: employeeId,
          afterValue: { disciplineId: record.id, penaltyId: penalty.id, decisionNumber, effectiveDate: dto.effectiveDate }
        } });
        return record;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") throw new ConflictException("Hồ sơ đã có kỷ luật với số quyết định này.");
        if (error.code === "P2003" || error.code === "P2034") throw new ConflictException("Dữ liệu vừa thay đổi. Tải lại hồ sơ và thử lại.");
      }
      throw error;
    }
  }

  private async canManage(user: AuthenticatedUser, employeeId: string) {
    const account = user.account;
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true, departmentId: true } });
    if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    if (!account) return false;
    if (account.adminRole === "system_admin") return true;
    if (!(await this.dataScope.grantsFor(account.id, EMPLOYEE_MANAGE_KEYS)).length) return false;
    const scope = await this.dataScope.resolve(user, EMPLOYEE_MANAGE_KEYS);
    return scope.level === "company" || scope.departmentIds.includes(employee.departmentId) || scope.employeeIds.includes(employee.id);
  }
}
