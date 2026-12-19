import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { decodeLevel, encodeLevels, gradeBaseField, gradeComponentId } from "./salary-grade-rules";
import type { CreateSalaryGradeDto, UpdateSalaryGradeDto } from "./salary-grades.dto";
import { SALARY_MANAGE_PERMISSIONS, SalaryProfilesService } from "./salary-profiles.service";

const picker = {
  id: true, name: true, code: true, editable: true, kind: true, baseAmount: true, levels: { orderBy: { level: "asc" } }
} satisfies Prisma.SalaryGradeSelect;
const settings = {
  ...picker, description: true, updatedAt: true, status: true,
  positions: { select: { positionId: true }, orderBy: { positionId: "asc" } }
} satisfies Prisma.SalaryGradeSelect;

const changed = () => new ConflictException("Ngạch lương đã thay đổi. Vui lòng tải lại trước khi sửa.");
const clean = (value: string) => value.trim().normalize("NFC").replace(/\s+/gu, " ");

@Injectable()
export class SalaryGradesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly salaries: SalaryProfilesService,
    private readonly scope: DataScopeService,
    private readonly pii: PiiCipherService,
    private readonly audit: AuditService
  ) {}

  private async companyAccess({ account }: AuthenticatedUser) {
    if (!account) return false;
    return account.adminRole === "system_admin" ||
      (await this.scope.grantsFor(account.id, SALARY_MANAGE_PERMISSIONS)).some(grant => grant.scope === "company");
  }

  private async requireManager(user: AuthenticatedUser) {
    if (!user.account || !await this.companyAccess(user)) {
      throw new ForbiddenException("Cần quyền quản lý lương toàn công ty để cấu hình ngạch bậc.");
    }
    return user.account;
  }

  private scale({ baseAmount, levels, ...grade }: Prisma.SalaryGradeGetPayload<{ select: typeof picker }>) {
    return {
      ...grade,
      ...(baseAmount != null && { baseAmount: this.pii.decryptAmount(baseAmount, gradeBaseField) }),
      levels: levels.map(row => decodeLevel(row, this.pii))
    };
  }

  private present({ positions, status, description, updatedAt, ...grade }: Prisma.SalaryGradeGetPayload<{ select: typeof settings }>) {
    return { ...this.scale(grade), status, description, updatedAt, positionIds: positions.map(position => position.positionId) };
  }

  async list(user: AuthenticatedUser) {
    const account = await this.requireManager(user);
    const [grades, positions] = await Promise.all([
      this.prisma.salaryGrade.findMany({ select: settings, orderBy: [{ createdAt: "desc" }, { id: "asc" }] }),
      this.prisma.jobPosition.findMany({
        where: { status: "active" }, select: { id: true, name: true, code: true }, orderBy: { name: "asc" }
      })
    ]);
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId: account.employeeId, action: "salary_grade.list", entityType: "SalaryGrade", entityId: "catalog" }
    });
    return { items: grades.map(row => this.present(row)), positions };
  }

  async choices(user: AuthenticatedUser, employeeId: string, positionId: string) {
    await this.scope.assertEmployeeInScope(await this.scope.resolve(user, EMPLOYEE_MANAGE_KEYS), employeeId);
    if (!(await this.salaries.access(user, employeeId)).canManage) {
      throw new ForbiddenException("Không có quyền quản lý lương của nhân sự này.");
    }
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { positionId: true } });
    if (!employee) throw new NotFoundException("Không tìm thấy nhân sự.");
    // A scoped editor cannot use a draft transfer to browse every pay scale.
    if (employee.positionId !== positionId && !await this.companyAccess(user)) {
      throw new ForbiddenException("Lưu vị trí mới của nhân sự trước khi chọn ngạch bậc.");
    }
    const [grades, componentId] = await Promise.all([
      this.prisma.salaryGrade.findMany({
        where: { status: "active", positions: { some: { positionId, position: { status: "active" } } } },
        select: picker, orderBy: { codeKey: "asc" }
      }),
      gradeComponentId(this.prisma)
    ]);
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(), actorId: user.account!.employeeId,
        action: "salary_grade.view", entityType: "Employee", entityId: employeeId, afterValue: { positionId }
      }
    });
    return { items: grades.map(row => this.scale(row)), componentId };
  }

  create(user: AuthenticatedUser, dto: CreateSalaryGradeDto) {
    return this.save(user, dto);
  }

  update(user: AuthenticatedUser, id: string, dto: UpdateSalaryGradeDto) {
    return this.save(user, dto, id);
  }

  private async save(user: AuthenticatedUser, dto: CreateSalaryGradeDto | UpdateSalaryGradeDto, id?: string) {
    const account = await this.requireManager(user);
    try {
      return await this.prisma.$transaction(async tx => {
        const before = id ? await tx.salaryGrade.findUnique({ where: { id }, select: settings }) : null;
        if (id && !before) throw new NotFoundException("Không tìm thấy ngạch lương.");
        if (before && (!("updatedAt" in dto) || dto.updatedAt !== before.updatedAt.toISOString())) throw changed();
        const previous = before && this.present(before);
        const code = clean(dto.code ?? previous!.code);
        const name = clean(dto.name ?? previous!.name);
        const description = dto.description === undefined ? previous?.description ?? null : dto.description?.trim() || null;
        if (!code || !name || [name, code, description].some(text => text?.includes("\0"))) {
          throw new BadRequestException("Kiểm tra mã, tên và mô tả ngạch.");
        }
        const kind = dto.kind ?? previous!.kind;
        const status = dto.status ?? previous!.status;
        const editable = dto.editable ?? previous!.editable;
        const positionIds = dto.positionIds ?? previous!.positionIds;
        if (!positionIds.length && status === "active") throw new BadRequestException("Chọn vị trí áp dụng.");
        if (status === "active" || dto.positionIds) {
          const count = await tx.jobPosition.count({ where: { id: { in: positionIds }, status: "active" } });
          if (count !== positionIds.length) throw new BadRequestException("Vị trí đã ngừng hoạt động hoặc không tồn tại.");
        }
        if (previous && kind !== previous.kind && !dto.levels) {
          throw new BadRequestException("Khi đổi loại ngạch, hãy nhập lại các mức lương.");
        }
        const base = kind === "coefficient" ? dto.baseAmount ?? previous?.baseAmount : undefined;
        if (kind === "coefficient" && !base) throw new BadRequestException("Nhập mức lương cơ sở.");
        if (kind !== "coefficient" && dto.baseAmount !== undefined) {
          throw new BadRequestException("Chỉ nhập lương cơ sở cho ngạch theo hệ số.");
        }
        const data = {
          code, codeKey: code.toLocaleLowerCase("vi-VN"), name, description, status, editable, kind,
          baseAmount: base === undefined ? null : this.pii.encryptAmount(base, gradeBaseField)
        };
        // A PATCH containing only a new base must reprice every configured step.
        // Employee agreements remain historical snapshots.
        const rows = dto.levels ?? (previous && base !== previous.baseAmount
          ? previous.levels.map(({ level, months, coefficient }) => ({ level, months, coefficient }))
          : undefined);
        const levels = rows && encodeLevels(kind, rows, this.pii, base);
        const positions = positionIds.map(positionId => ({ positionId }));
        const grade = before
          ? await tx.salaryGrade.update({
              where: { id: before.id, updatedAt: before.updatedAt },
              data: {
                ...data,
                updatedAt: new Date(Math.max(Date.now(), before.updatedAt.getTime() + 1)),
                ...(dto.positionIds && { positions: { deleteMany: {}, create: positions } }),
                ...(levels && { levels: { deleteMany: {}, create: levels } })
              },
              select: settings
            })
          : await tx.salaryGrade.create({
              data: { ...data, createdById: account.id, levels: { create: levels! }, positions: { create: positions } },
              select: settings
            });
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(), actorId: account.employeeId,
            action: before ? "salary_grade.update" : "salary_grade.create",
            entityType: "SalaryGrade", entityId: grade.id,
            beforeValue: before ? { status: before.status, version: before.updatedAt.toISOString() } : undefined,
            afterValue: { status, positionIds, version: grade.updatedAt.toISOString(), levelCount: grade.levels.length }
          }
        });
        return this.present(grade);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") throw new ConflictException("Mã ngạch hoặc số bậc đã có.");
        if (error.code === "P2025" || error.code === "P2003") throw changed();
      }
      throw error;
    }
  }
}
