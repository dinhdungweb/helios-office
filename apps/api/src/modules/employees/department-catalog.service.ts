import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { EMPLOYEE_SYNC_QUEUE } from "../../common/queue/queue.constants";
import { QueueService, QueueUnavailableError } from "../../common/queue/queue.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeFieldsService } from "../employee-fields/employee-fields.service";
import type { DepartmentCatalogDto, UpdateDepartmentCatalogDto } from "./department-catalog.dto";
import { catalogId } from "./department-import";

const ENTITY = "DepartmentCatalog";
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

  async list() {
    const used = { where: { status: "active" as const }, select: { name: true }, orderBy: { code: "asc" as const } };
    const rows = await this.prisma.departmentCatalog.findMany({ include: { unitOf: used, typeOf: used }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    const accounts = await this.prisma.userAccount.findMany({
      where: { id: { in: [...new Set(rows.flatMap(({ createdById, updatedById }) => [createdById, updatedById]).filter((id): id is string => id !== null))] } },
      select: { id: true, displayName: true }
    });
    const names = new Map(accounts.map(({ id, displayName }) => [id, displayName]));
    return rows.map(({ unitOf, typeOf, createdById, updatedById, ...row }) => ({
      ...row,
      createdByName: names.get(createdById ?? "") ?? null,
      updatedByName: names.get(updatedById ?? "") ?? null,
      departments: [...unitOf, ...typeOf].map(({ name }) => name)
    }));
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

  // The foreign keys empty the value on the departments that use a deleted row.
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
      const { count } = await tx.departmentCatalog.deleteMany({ where: { id: { in: rows.map(({ id }) => id) } } });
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

const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
