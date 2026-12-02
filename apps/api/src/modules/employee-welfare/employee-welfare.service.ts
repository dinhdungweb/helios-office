import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type EmployeeWelfareGrant } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import type { AssignEmployeeWelfareDto } from "./employee-welfare.dto";

const amountField = { table: "EmployeeWelfareGrant", column: "amount" };

const eligibility = {
  id: true, departmentId: true, positionId: true, jobTitleId: true, jobTitle: { select: { levelId: true } }
} satisfies Prisma.EmployeeSelect;
type Profile = Prisma.EmployeeGetPayload<{ select: typeof eligibility }>;

const packageSelect = {
  id: true, name: true, startDate: true, endDate: true,
  items: { select: { amount: true, paymentMethod: true, benefit: { select: { id: true, name: true, status: true } } } }
} satisfies Prisma.WelfarePackageSelect;

const asDay = (value: Date | null) => value?.toISOString().slice(0, 10) ?? null;

function eligiblePackages(employee: Profile): Prisma.WelfarePackageWhereInput {
  return {
    status: "active",
    AND: [
      { OR: [{ positionId: null }, { positionId: employee.positionId }] },
      { OR: [{ jobTitleId: null }, { jobTitleId: employee.jobTitleId }] },
      { OR: [{ jobLevelId: null }, { jobLevelId: employee.jobTitle?.levelId ?? null }] }
    ]
  };
}

function packageLines(pkg: Prisma.WelfarePackageGetPayload<{ select: typeof packageSelect }>) {
  const seen = new Set<string>();
  const lines = [];
  for (const { benefit, amount, paymentMethod } of pkg.items) {
    if (!benefit || benefit.status !== "active" || seen.has(benefit.id)) return [];
    seen.add(benefit.id);
    lines.push({ benefitId: benefit.id, benefitName: benefit.name, amount, paymentMethod });
  }
  return lines;
}

@Injectable()
export class EmployeeWelfareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: DataScopeService,
    private readonly salary: SalaryProfilesService,
    private readonly pii: PiiCipherService,
    private readonly audit: AuditService
  ) {}

  async list(user: AuthenticatedUser, employeeId: string) {
    const employee = await this.employee(employeeId);
    const own = user.account?.employeeId === employeeId;
    const canAssign = await this.canAssign(user, employee);
    if (!own && !canAssign) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");

    const query: PromiseLike<EmployeeWelfareGrant[]> = this.prisma.employeeWelfareGrant.findMany({
      where: { employeeId }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }, { id: "asc" }]
    });
    const [salary, grants, benefits, packages] = await Promise.all([
      this.salary.access(user, employeeId),
      query,
      canAssign ? this.prisma.welfareBenefit.findMany({
        where: { status: "active" }, select: { id: true, name: true, amount: true }, orderBy: [{ name: "asc" }, { id: "asc" }]
      }) : [],
      canAssign ? this.prisma.welfarePackage.findMany({
        where: eligiblePackages(employee), select: packageSelect, orderBy: [{ name: "asc" }, { id: "asc" }]
      }) : []
    ]);
    if (!own && salary.canView && grants.length) {
      await this.prisma.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId,
        action: "employee.welfare.view_amount", entityType: "Employee", entityId: employeeId
      } });
    }
    return {
      permissions: { canAssign, canViewAmount: salary.canView, canSetAmount: canAssign && salary.canManage },
      benefits: benefits.map(({ id, name, amount }) => ({ id, name, amount: salary.canManage ? amount : null })),
      packages: packages.flatMap((pkg) => {
        const lines = packageLines(pkg);
        return lines.length ? [{
          id: pkg.id, name: pkg.name, startDate: asDay(pkg.startDate), endDate: asDay(pkg.endDate),
          items: lines.map(({ benefitId, benefitName, amount, paymentMethod }) => ({ benefitId, benefitName, amount: salary.canManage ? amount : null, paymentMethod }))
        }] : [];
      }),
      entries: grants.map(({ id, benefitName, packageName, effectiveDate, amount, paymentMethod }) => ({
        id, benefitName, packageName, effectiveDate: effectiveDate.toISOString().slice(0, 10),
        amount: salary.canView ? this.pii.decryptAmount(amount, amountField) : null, paymentMethod
      }))
    };
  }

  async assign(user: AuthenticatedUser, employeeId: string, dto: AssignEmployeeWelfareDto) {
    const employee = await this.employee(employeeId);
    if (!(await this.canAssign(user, employee))) throw new ForbiddenException("Cần quyền quản lý hồ sơ trong phạm vi.");
    if (Boolean(dto.benefitId) === Boolean(dto.packageId)) throw new BadRequestException("Chọn một phúc lợi hoặc một gói phúc lợi.");
    if (dto.packageId && (dto.amount != null || dto.paymentMethod != null)) throw new BadRequestException("Gói phúc lợi dùng số tiền và hình thức từ danh mục.");
    if (dto.benefitId && !dto.paymentMethod) throw new BadRequestException("Hãy chọn hình thức hưởng phúc lợi.");
    if (dto.amount != null && !(await this.salary.access(user, employeeId)).canManage) {
      throw new ForbiddenException("Cần quyền quản lý lương để thay đổi số tiền.");
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: eligibility });
        if (current.departmentId !== employee.departmentId) throw new ConflictException("Phòng ban của nhân viên vừa thay đổi. Tải lại hồ sơ và thử lại.");
        const effectiveDate = new Date(`${dto.effectiveDate}T00:00:00.000Z`);
        const source = await this.source(tx, current, dto);
        const rows = await tx.employeeWelfareGrant.createManyAndReturn({
          data: source.lines.map(({ amount, ...line }) => ({
            ...line, employeeId, effectiveDate, packageId: source.packageId, packageName: source.packageName,
            amount: this.pii.encryptAmount(amount, amountField)
          })),
          select: { id: true }
        });
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorId: user.account?.employeeId, action: "employee.welfare.assign",
          entityType: "Employee", entityId: employeeId,
          afterValue: { grantIds: rows.map(({ id }) => id), benefitIds: source.lines.map(({ benefitId }) => benefitId), packageId: source.packageId, effectiveDate: dto.effectiveDate }
        } });
        return { ids: rows.map(({ id }) => id) };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") throw new ConflictException("Một khoản phúc lợi đã được gán cho nhân viên vào ngày này.");
        if (error.code === "P2034" || error.code === "P2003") throw new ConflictException("Dữ liệu vừa thay đổi. Tải lại hồ sơ và thử lại.");
        if (error.code === "P2025") throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
      }
      throw error;
    }
  }

  private async source(tx: Prisma.TransactionClient, employee: Profile, dto: AssignEmployeeWelfareDto) {
    if (dto.benefitId) {
      const benefit = await tx.welfareBenefit.findFirst({
        where: { id: dto.benefitId, status: "active" }, select: { id: true, name: true, amount: true }
      });
      if (!benefit) throw new BadRequestException("Phúc lợi không còn hoạt động. Hãy chọn lại.");
      return {
        packageId: null, packageName: null,
        lines: [{ benefitId: benefit.id, benefitName: benefit.name, amount: dto.amount ?? benefit.amount, paymentMethod: dto.paymentMethod ?? null }]
      };
    }
    const pkg = await tx.welfarePackage.findFirst({ where: { ...eligiblePackages(employee), id: dto.packageId }, select: packageSelect });
    if (!pkg) throw new BadRequestException("Gói phúc lợi không còn hoạt động hoặc không áp dụng cho hồ sơ này.");
    const start = asDay(pkg.startDate);
    const end = asDay(pkg.endDate);
    if ((start && dto.effectiveDate < start) || (end && dto.effectiveDate > end)) {
      throw new BadRequestException("Ngày hưởng nằm ngoài thời gian áp dụng của gói.");
    }
    const lines = packageLines(pkg);
    if (!lines.length) throw new BadRequestException("Gói chứa phúc lợi bị trùng, đã lưu trữ hoặc chưa chọn.");
    return { packageId: pkg.id, packageName: pkg.name, lines };
  }

  private async employee(id: string) {
    const employee = await this.prisma.employee.findUnique({ where: { id }, select: eligibility });
    if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    return employee;
  }

  private async canAssign(user: AuthenticatedUser, employee: Profile) {
    const account = user.account;
    if (!account) return false;
    if (account.adminRole === "system_admin") return true;
    if (!(await this.scope.grantsFor(account.id, EMPLOYEE_MANAGE_KEYS)).length) return false;
    const scope = await this.scope.resolve(user, EMPLOYEE_MANAGE_KEYS);
    return scope.level === "company" || scope.departmentIds.includes(employee.departmentId) || scope.employeeIds.includes(employee.id);
  }
}
