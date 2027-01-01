import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { EMPLOYEE_SYNC_QUEUE } from "../../common/queue/queue.constants";
import { QueueService, QueueUnavailableError } from "../../common/queue/queue.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeFieldsService } from "../employee-fields/employee-fields.service";
import { catalogHistoryWhere, readCatalogHistory, type CatalogHistoryQuery } from "../employee-records/personnel-catalog";
import type { DepartmentCatalogDto, UpdateDepartmentCatalogDto } from "./department-catalog.dto";
import { BUSINESS_UNITS, catalogId, DEPARTMENT_TYPES } from "./department-import";

const ENTITY = "DepartmentCatalog";
const PREFIX = "department_catalog.";
const KINDS = [{ kind: "businessUnit", labels: BUSINESS_UNITS }, { kind: "departmentType", labels: DEPARTMENT_TYPES }] as const;
export type EmployeeSyncJobData = { requestId: string; actorId: string | null; actorAccountId: string };

// HR-09: "Khối nghiệp vụ" and "Loại phòng ban". Names may repeat, as on 1Office.
@Injectable()
export class DepartmentCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly fields: EmployeeFieldsService,
    private readonly queue: QueueService
  ) {}

  // The release pipeline accepts additive DDL only, so main.ts calls this before the API listens. The built-in ones are
  // added once: a later restart must not bring back a row that was deleted. A value that a department
  // holds without a row gets one named after itself; departments are never rewritten.
  async install() {
    await this.prisma.$transaction(async (tx) => {
      const { count: first } = await tx.auditLog.createMany({
        data: [{ id: "hr09-install-department-catalogs-v1", action: "department_catalog.install", entityType: ENTITY, entityId: "hr09-built-in" }],
        skipDuplicates: true
      });
      if (first) {
        const now = Date.now();
        await tx.departmentCatalog.createMany({
          data: KINDS.flatMap(({ kind, labels }) => Object.entries(labels).map(([id, name], index, all) => ({ id, kind, name, createdAt: new Date(now - (all.length - index) * 1000) }))),
          skipDuplicates: true
        });
      }
      const known = new Set((await tx.departmentCatalog.findMany({ select: { id: true } })).map(({ id }) => id));
      const departments = await tx.department.findMany({ select: { businessUnit: true, departmentType: true } });
      const missing = KINDS.flatMap(({ kind }) => [...new Set(departments.map((department) => department[kind]))]
        .filter((id): id is string => Boolean(id?.trim()) && !known.has(id!))
        .map((id) => ({ id, kind, name: id })));
      if (missing.length) await tx.departmentCatalog.createMany({ data: missing, skipDuplicates: true });
    });
  }

  async list() {
    const used = { where: { status: "active" as const }, select: { name: true }, orderBy: { code: "asc" as const } };
    const rows = await this.prisma.departmentCatalog.findMany({ include: { unitOf: used, typeOf: used }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    const accounts = await this.prisma.userAccount.findMany({
      where: { id: { in: [...new Set(rows.flatMap(({ createdById, updatedById }) => [createdById, updatedById]).filter((id): id is string => id !== null))] } },
      select: { id: true, displayName: true, employee: { select: { avatarUrl: true } } }
    });
    const people = new Map(accounts.map((account) => [account.id, account]));
    return rows.map(({ unitOf, typeOf, createdById, updatedById, ...row }) => ({
      ...row,
      createdById, updatedById,
      createdByName: people.get(createdById ?? "")?.displayName ?? null,
      createdByAvatarUrl: people.get(createdById ?? "")?.employee?.avatarUrl ?? null,
      updatedByName: people.get(updatedById ?? "")?.displayName ?? null,
      updatedByAvatarUrl: people.get(updatedById ?? "")?.employee?.avatarUrl ?? null,
      departments: [...unitOf, ...typeOf].map(({ name }) => name)
    }));
  }

  async history(id: string, query: CatalogHistoryQuery) {
    return readCatalogHistory(this.prisma, catalogHistoryWhere(ENTITY, PREFIX, id, query), PREFIX, [], query.page, catalogDifferences);
  }

  async create(user: AuthenticatedUser, body: DepartmentCatalogDto) {
    const who = this.who(user);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const taken = new Set((await tx.departmentCatalog.findMany({ select: { id: true } })).map(({ id }) => id));
        const row = await tx.departmentCatalog.create({
          data: { id: catalogId(body.kind, body.name, taken, randomUUID), kind: body.kind, name: body.name, active: body.active ?? true, createdById: who.actorAccountId }
        });
        await tx.auditLog.create({ data: { ...who, action: "department_catalog.create", entityType: ENTITY, entityId: row.id, afterValue: json(row) } });
        return row;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ConflictException("Danh mục vừa được người khác thay đổi. Hãy thử lại.");
      throw error;
    }
  }

  async update(user: AuthenticatedUser, id: string, body: UpdateDepartmentCatalogDto) {
    const who = this.who(user);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "DepartmentCatalog" WHERE "id" = ${id} FOR UPDATE`;
      const before = await tx.departmentCatalog.findUnique({ where: { id } });
      if (!before) throw new NotFoundException("Bản ghi không còn tồn tại.");
      const row = await tx.departmentCatalog.update({ where: { id }, data: { name: body.name, active: body.active, updatedById: who.actorAccountId, updatedAt: new Date() } });
      await tx.auditLog.create({ data: { ...who, action: "department_catalog.update", entityType: ENTITY, entityId: id, beforeValue: json(before), afterValue: json(row) } });
      return row;
    });
  }

  // Departments that use a deleted row are left with an empty value.
  async remove(user: AuthenticatedUser, ids: string[]) {
    const who = this.who(user);
    return this.prisma.$transaction(async (tx) => {
      const used = { select: { id: true } };
      const rows = await tx.departmentCatalog.findMany({ where: { id: { in: ids } }, include: { unitOf: used, typeOf: used } });
      for (const { unitOf, typeOf, ...row } of rows) {
        await tx.auditLog.create({
          data: { ...who, action: "department_catalog.delete", entityType: ENTITY, entityId: row.id, beforeValue: json({ ...row, departmentIds: [...unitOf, ...typeOf].map(({ id }) => id) }) }
        });
      }
      const found = rows.map(({ id }) => id);
      await tx.department.updateMany({ where: { businessUnit: { in: found } }, data: { businessUnit: null } });
      await tx.department.updateMany({ where: { departmentType: { in: found } }, data: { departmentType: null } });
      const { count } = await tx.departmentCatalog.deleteMany({ where: { id: { in: found } } });
      return { deleted: count };
    });
  }

  async syncEmployees(user: AuthenticatedUser) {
    const { actorId, actorAccountId } = this.who(user);
    const fields = await this.fields.autoFieldCount();
    if (!fields) return { fields };
    try {
      await this.queue.add<EmployeeSyncJobData>(EMPLOYEE_SYNC_QUEUE, "departments", { requestId: randomUUID(), actorId, actorAccountId });
    } catch (error) {
      if (error instanceof QueueUnavailableError) throw new ServiceUnavailableException("Hàng đợi xử lý nền đang tạm ngưng. Hãy thử lại sau.");
      throw error;
    }
    return { fields };
  }

  private who(user: AuthenticatedUser) {
    const account = user.account;
    if (!account) throw new BadRequestException("Không xác định được tài khoản thực hiện.");
    return { ...this.audit.contextFields(), actorId: account.employeeId ?? null, actorAccountId: account.id };
  }
}

// The form of a business unit names its first field differently from the one of a department type.
function catalogDifferences(before: Prisma.JsonValue | null, after: Prisma.JsonValue | null) {
  const [from, to] = [before, after].map((value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {}));
  const name = (to.kind ?? from.kind) === "businessUnit" ? "Tên nghiệp vụ" : "Tiêu đề";
  const status = (row: Prisma.JsonObject) => (row.active === false ? "Không hoạt động" : "Hoạt động");
  return [[name, String(from.name ?? "--"), String(to.name ?? "--")], ["Trạng thái", status(from as Prisma.JsonObject), status(to as Prisma.JsonObject)]]
    .map(([label, old, value]) => ({ label, before: old, after: value, changed: old !== value }));
}

const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
