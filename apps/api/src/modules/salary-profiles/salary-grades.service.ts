import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { encodeLevels, gradeBaseField, positionSalaryFields } from "./salary-grade-rules";
import { gradePicker, gradeScale, readGradeChoices } from "./salary-grade-choices";
import { duplicateGradeCode, prepareGradeImport } from "./salary-grade-import";
import { gradeImportRows, gradeUploadName, positionLabelKey, readGradeWorkbook, writeGradeWorkbook } from "./salary-grade-workbook";
import type {
  CreateGradePositionDto, CreateSalaryGradeDto, ImportSalaryGradesDto, SalaryGradeVersionDto, UpdateSalaryGradeDto
} from "./salary-grades.dto";
import { SALARY_MANAGE_PERMISSIONS, SalaryProfilesService } from "./salary-profiles.service";

const settings = {
  ...gradePicker, description: true, updatedAt: true, status: true,
  positions: { select: { positionId: true }, orderBy: { positionId: "asc" } }
} satisfies Prisma.SalaryGradeSelect;

const catalogOrder = [{ createdAt: "asc" }, { codeKey: "asc" }] satisfies Prisma.SalaryGradeOrderByWithRelationInput[];
const gradeImportField = { table: "SalaryGradeImport", column: "payload" };
const importSummary = {
  id: true, createdBy: true, createdAt: true, finishedAt: true, total: true, skipped: true,
  failed: true, imported: true, importedGrades: true, fileName: true
} satisfies Prisma.SalaryGradeImportSelect;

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

  private present({ positions, status, description, updatedAt, ...grade }: Prisma.SalaryGradeGetPayload<{ select: typeof settings }>) {
    return { ...gradeScale(grade, this.pii), status, description, updatedAt, positionIds: positions.map(position => position.positionId) };
  }

  async list(user: AuthenticatedUser) {
    const account = await this.requireManager(user);
    const [grades, positions] = await Promise.all([
      this.prisma.salaryGrade.findMany({ select: settings, orderBy: catalogOrder }),
      this.prisma.jobPosition.findMany({
        where: { status: "active" }, select: { id: true, name: true, code: true }, orderBy: { name: "asc" }
      })
    ]);
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId: account.employeeId, action: "salary_grade.list", entityType: "SalaryGrade", entityId: "catalog" }
    });
    return { items: grades.map(row => this.present(row)), positions };
  }

  private async positionAdministrator(user: AuthenticatedUser) {
    const account = await this.requireManager(user);
    if (account.adminRole !== "system_admin" || account.accountStatus !== "active") {
      throw new ForbiddenException("Cần quyền quản trị hệ thống để thêm vị trí từ ngạch bậc lương.");
    }
    return account;
  }

  async positionOptions(user: AuthenticatedUser) {
    await this.positionAdministrator(user);
    const options = {
      where: { status: "active" }, select: { id: true, name: true }, orderBy: { name: "asc" }
    } as const;
    const [titles, groups, positions] = await Promise.all([
      this.prisma.jobTitle.findMany(options),
      this.prisma.permissionGroup.findMany(options),
      this.prisma.jobPosition.findMany({
        where: options.where, orderBy: options.orderBy, select: { id: true, settings: { select: { parentId: true } } }
      })
    ]);
    const active = new Set(positions.map(item => item.id));
    const parents = positions.map(({ id, settings }) => ({
      id, parentId: settings?.parentId && active.has(settings.parentId) ? settings.parentId : null
    }));
    return { titles, groups, parents };
  }

  async createPosition(user: AuthenticatedUser, dto: CreateGradePositionDto) {
    const account = await this.positionAdministrator(user);
    const name = clean(dto.name);
    const requestedCode = clean(dto.code ?? "");
    const description = dto.description?.trim() || null;
    if (!name || [name, requestedCode, description].some(text => text?.includes("\0"))) {
      throw new BadRequestException("Kiểm tra mã, tên và mô tả vị trí.");
    }
    const { parentId, titleId, permissionGroupId, salaryMin, salaryMax } = dto;
    if (salaryMin !== undefined && salaryMax !== undefined && salaryMin > salaryMax) {
      throw new BadRequestException("Lương Min không được lớn hơn Lương Max.");
    }
    try {
      return await this.prisma.$transaction(async tx => {
        // Serialize automatic code allocation and normalized duplicate checks.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('hr10.position.create'))::text`;
        const current = await tx.jobPosition.findMany({ select: { code: true, name: true } });
        if (current.some(row => positionLabelKey(row.name) === positionLabelKey(name))) {
          throw new ConflictException("Tên vị trí đã tồn tại.");
        }
        const codes = new Set(current.map(row => clean(row.code).toLocaleLowerCase("vi-VN")));
        let code = requestedCode;
        if (code && codes.has(code.toLocaleLowerCase("vi-VN"))) throw new ConflictException("Mã vị trí đã tồn tại.");
        if (!code) {
          let next = 1;
          do { code = "POS-" + String(next++).padStart(4, "0"); } while (codes.has(code.toLowerCase()));
        }
        // Lock referenced rows until commit so an archive cannot invalidate a
        // choice between checking its status and inserting the settings.
        if (parentId) {
          const [parent] = await tx.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "JobPosition" WHERE "id" = ${parentId} AND "status" = 'active' FOR SHARE
          `;
          if (!parent) throw new ConflictException("Vị trí cha không tồn tại hoặc đã ngừng hoạt động.");
        }
        const [title] = titleId ? await tx.$queryRaw<{ name: string }[]>`
          SELECT "name" FROM "JobTitle" WHERE "id" = ${titleId} AND "status" = 'active' FOR SHARE
        ` : [];
        if (titleId && !title) throw new ConflictException("Chức danh không tồn tại hoặc đã ngừng hoạt động.");
        if (permissionGroupId) {
          const [group] = await tx.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "PermissionGroup" WHERE "id" = ${permissionGroupId} AND "status" = 'active' FOR SHARE
          `;
          if (!group) throw new ConflictException("Nhóm quyền không tồn tại hoặc đã ngừng hoạt động.");
        }
        const position = await tx.jobPosition.create({
          data: { code, name, family: title?.name ?? null, description },
          select: { id: true, code: true, name: true }
        });
        // The group is a position attribute only. Never assign users or roles.
        await tx.jobPositionSettings.create({
          data: {
            id: position.id, parentId, titleId, permissionGroupId,
            salaryMin: salaryMin === undefined ? null : this.pii.encryptAmount(salaryMin, positionSalaryFields.min),
            salaryMax: salaryMax === undefined ? null : this.pii.encryptAmount(salaryMax, positionSalaryFields.max)
          },
          select: { id: true }
        });
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(), actorId: account.employeeId, actorAccountId: account.id,
            action: "job_position.create", entityType: "JobPosition", entityId: position.id,
            afterValue: { source: "salary_grade", parentId, titleId, permissionGroupId }
          }
        });
        return position;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") throw new ConflictException("Mã hoặc tên vị trí đã tồn tại.");
        if (error.code === "P2003") throw new ConflictException("Danh mục đã thay đổi. Vui lòng tải lại.");
      }
      throw error;
    }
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
    return readGradeChoices(this.prisma, this.pii, this.audit, user.account!.employeeId, employeeId, positionId);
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
        if (error.code === "P2002") throw new ConflictException(duplicateGradeCode);
        if (error.code === "P2025" || error.code === "P2003") throw changed();
      }
      throw error;
    }
  }

  async remove(user: AuthenticatedUser, id: string, updatedAt: string) {
    await this.removeSelected(user, [{ id, updatedAt }]);
    return { id };
  }

  async removeSelected(user: AuthenticatedUser, items: SalaryGradeVersionDto[]) {
    const account = await this.requireManager(user);
    const ids = items.map(item => item.id);
    const versions = new Map(items.map(item => [item.id, item.updatedAt]));
    return this.prisma.$transaction(async tx => {
      // New contract/profile selections hold a FOR SHARE lock until the linked
      // line is stored. Lock in a stable order to serialize overlapping batches.
      const grades = await tx.$queryRaw<Array<{ id: string; status: string; updatedAt: Date }>>`
        SELECT "id", "status", "updatedAt" FROM "SalaryGrade"
        WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE
      `;
      if (grades.length !== ids.length) throw new NotFoundException("Không tìm thấy ngạch lương.");
      if (grades.some(row => row.updatedAt.toISOString() !== versions.get(row.id))) throw changed();
      if (await tx.salaryProfileLine.findFirst({ where: { gradeId: { in: ids } }, select: { id: true } })) {
        throw new ConflictException("Ngạch lương đã được sử dụng. Hãy chuyển trạng thái sang Không hoạt động.");
      }
      const { count } = await tx.salaryGrade.deleteMany({ where: { id: { in: ids } } });
      if (count !== ids.length) throw changed();
      await tx.auditLog.createMany({
        data: grades.map(({ id, status, updatedAt }) => ({
          ...this.audit.contextFields(), actorId: account.employeeId, action: "salary_grade.delete",
          entityType: "SalaryGrade", entityId: id, beforeValue: { status, version: updatedAt.toISOString() }
        }))
      });
      return { count };
    });
  }

  async exportWorkbook(user: AuthenticatedUser, ids?: string[]) {
    const account = await this.requireManager(user);
    const [grades, positions] = await Promise.all([
      this.prisma.salaryGrade.findMany({
        where: ids ? { id: { in: ids } } : {}, select: settings, orderBy: catalogOrder
      }),
      this.prisma.jobPosition.findMany({ select: { id: true, name: true } })
    ]);
    if (ids && grades.length !== ids.length) throw changed();
    const result = await writeGradeWorkbook(grades.map(row => this.present(row)), positions);
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(), actorId: account.employeeId, action: "salary_grade.export",
        entityType: "SalaryGrade", entityId: "catalog", afterValue: { count: grades.length }
      }
    });
    return result;
  }

  async importWorkbook(user: AuthenticatedUser, input: ImportSalaryGradesDto, file?: Express.Multer.File) {
    const account = await this.requireManager(user);
    const createdAt = new Date();
    const rows = await readGradeWorkbook(file, input);
    const fileName = gradeUploadName(file!.originalname);
    return this.prisma.$transaction(async tx => {
      // Inactive names are reserved: a retired "Sales, Marketing" must never
      // be interpreted as the two active positions "Sales" and "Marketing".
      const positions = await tx.jobPosition.findMany({ select: { id: true, name: true, status: true } });
      const existing = await tx.salaryGrade.findMany({ select: { codeKey: true } });
      const { groups, issues } = prepareGradeImport(rows, positions, new Set(existing.map(g => g.codeKey)), account.id, this.pii);
      // A concurrent manual creation wins. Never update or replace another grade in an import.
      const added = groups.size ? await tx.salaryGrade.createManyAndReturn({
        data: [...groups.values()].map(g => g.data), skipDuplicates: true, select: { id: true, codeKey: true }
      }) : [];
      const ids = new Map(added.map(item => [item.codeKey, item.id]));
      for (const [key, candidate] of groups) {
        if (!ids.has(key)) {
          for (const row of candidate.lines) issues.push({ row, kind: "skipped", message: duplicateGradeCode });
        }
      }
      if (added.length) {
        await tx.salaryGradeLevel.createMany({
          data: added.flatMap(({ id, codeKey }) => groups.get(codeKey)!.levels.map(step => ({ ...step, gradeId: id })))
        });
        await tx.salaryGradePosition.createMany({
          data: added.flatMap(({ id, codeKey }) => groups.get(codeKey)!.positionIds.map(positionId => ({ positionId, gradeId: id })))
        });
      }

      const detail = gradeImportRows(rows, issues);
      const failed = issues.filter(issue => issue.kind === "error").length;
      const result = {
        createdAt, finishedAt: new Date(), createdBy: account.displayName, total: rows.length,
        imported: rows.length - issues.length, skipped: issues.length - failed, failed, importedGrades: added.length
      };
      const saved = await tx.salaryGradeImport.create({
        data: {
          ...result, createdById: account.id, fileName,
          payload: this.pii.encrypt(JSON.stringify(detail), gradeImportField)
        }, select: { id: true }
      });
      const actor = { ...this.audit.contextFields(), actorId: account.employeeId, actorAccountId: account.id };
      if (added.length) await tx.auditLog.createMany({
        data: added.map(({ id, codeKey }) => ({
          ...actor, action: "salary_grade.create", entityType: "SalaryGrade", entityId: id,
          afterValue: { importId: saved.id, levelCount: groups.get(codeKey)!.levels.length }
        }))
      });
      await tx.auditLog.create({
        data: {
          ...actor, action: "salary_grade.import", entityType: "SalaryGradeImport", entityId: saved.id,
          afterValue: { imported: result.imported, skipped: result.skipped, failed, importedGrades: added.length }
        }
      });
      return { id: saved.id, ...result, fileName, issues, rows: detail };
    }, { timeout: 30_000 });
  }

  async importHistory(user: AuthenticatedUser) {
    await this.requireManager(user);
    const items = await this.prisma.salaryGradeImport.findMany({
      select: importSummary, orderBy: [{ createdAt: "desc" }, { id: "asc" }]
    });
    return { items };
  }

  async importDetail(user: AuthenticatedUser, id: string) {
    const account = await this.requireManager(user);
    const entry = await this.prisma.salaryGradeImport.findUnique({
      where: { id }, select: { ...importSummary, payload: true }
    });
    if (!entry) throw new NotFoundException("Không tìm thấy lần import ngạch lương.");
    const { payload, ...summary } = entry;
    const rows = JSON.parse(this.pii.decrypt(payload, gradeImportField)) as ReturnType<typeof gradeImportRows>;
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(), actorId: account.employeeId, action: "salary_grade.import_view",
        entityType: "SalaryGradeImport", entityId: id
      }
    });
    return { ...summary, rows };
  }

}
