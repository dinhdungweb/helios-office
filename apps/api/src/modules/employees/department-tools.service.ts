import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { checkCatalogImport, readCatalogImportHistory, type CatalogImportBody } from "../employee-records/personnel-catalog";
import {
  BUSINESS_UNITS, DEPARTMENT_IMPORT_FIELDS, DEPARTMENT_TYPES, PERMISSION_STRUCTURES, planDepartmentImport, REQUIRED_IMPORT_FIELDS,
  type AutoCreateField, type CatalogItem
} from "./department-import";

const PREFIX = "department.";
const ACTIONS = ["create", "update", "archive", "restore", "delete"] as const;
const IMPORT_ACTION = PREFIX + "import";
const IMPORT_ENTITY = "DepartmentImport";
const PAGE = 50;

const named = { select: { id: true, name: true } } as const;
type Snapshot = Record<string, unknown> | null;
const snapshot = (value: Prisma.JsonValue | null): Snapshot => (value && typeof value === "object" && !Array.isArray(value) ? value : null);
const text = (value: unknown) => (typeof value === "string" ? value : "");
const supervisors = (value: Snapshot) => (Array.isArray(value?.supervisorIds) ? value.supervisorIds.filter((id): id is string => typeof id === "string") : []);
// "@position:<id>", "@positionRelative:<id>:branch" and "@permission:<id>" name a catalog row; anything else is an employee.
const supervisorKey = (id: string) => (id.startsWith("@") ? id.split(":")[1] ?? "" : id);

// HR-09: Lịch sử and Import of the Phòng ban page.
@Injectable()
export class DepartmentToolsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async history(page = 1) {
    const rows = await this.prisma.auditLog.findMany({
      where: { entityType: "Department", action: { in: ACTIONS.map((action) => PREFIX + action) } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE,
      take: PAGE + 1,
      select: {
        id: true, action: true, entityId: true, createdAt: true, beforeValue: true, afterValue: true,
        actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } }
      }
    });
    const shown = rows.slice(0, PAGE).map((row) => ({ ...row, before: snapshot(row.beforeValue), after: snapshot(row.afterValue) }));
    const names = await this.supervisorNames(shown.flatMap(({ before, after }) => [...supervisors(before), ...supervisors(after)]));

    return {
      entries: shown.map(({ id, action, entityId, createdAt, before, after, actorAccount, employee }) => {
        const verb = action.slice(PREFIX.length);
        const current = after ?? before;
        return {
          id, action: verb, createdAt,
          actor: actorAccount?.displayName ?? employee?.fullName ?? null,
          code: text(current?.code) || entityId,
          name: text(current?.name),
          // Trial offers the detail of an edit only.
          details: verb === "update" ? this.differences(before, after, names) : []
        };
      }),
      nextPage: rows.length > PAGE ? page + 1 : null
    };
  }

  private differences(before: Snapshot, after: Snapshot, names: Map<string, string>) {
    const label = (labels: Record<string, string>, value: unknown) => labels[text(value)] ?? text(value);
    const fields: [string, (value: Snapshot) => string][] = [
      ["Mã", (value) => text(value?.code)],
      ["Tiêu đề", (value) => text(value?.name)],
      ["Cấu trúc quyền", (value) => label(PERMISSION_STRUCTURES, value?.permissionStructure)],
      ["Đơn vị quản lý", (value) => (value?.isManagementUnit ? "Có" : "Không")],
      ["Phòng ban cha", (value) => text((value?.parent as Snapshot)?.name)],
      ["Khối nghiệp vụ", (value) => text((value?.businessUnitItem as Snapshot)?.name) || label(BUSINESS_UNITS, value?.businessUnit)],
      ["Loại phòng ban", (value) => text((value?.departmentTypeItem as Snapshot)?.name) || label(DEPARTMENT_TYPES, value?.departmentType)],
      ["Mô tả", (value) => text(value?.description)],
      ["Giám sát công việc", (value) => supervisors(value).map((id) => names.get(supervisorKey(id)) ?? "Đã xóa").join(", ")]
    ];
    return fields.map(([name, read]) => {
      const [from, to] = [read(before), read(after)];
      return { label: name, before: from || "--", after: to || "--", changed: from !== to };
    });
  }

  private async supervisorNames(ids: string[]) {
    const keys = [...new Set(ids.map(supervisorKey))];
    if (!keys.length) return new Map<string, string>();
    const where = { id: { in: keys } };
    const [employees, positions, groups] = await Promise.all([
      this.prisma.employee.findMany({ where, select: { id: true, fullName: true } }),
      this.prisma.jobPosition.findMany({ where, select: { id: true, name: true } }),
      this.prisma.permissionGroup.findMany({ where, select: { id: true, name: true } })
    ]);
    return new Map([...employees.map(({ id, fullName }) => [id, fullName] as const), ...[...positions, ...groups].map(({ id, name }) => [id, name] as const)]);
  }

  async importDepartments(user: AuthenticatedUser, body: CatalogImportBody & { autoCreate?: AutoCreateField[] }) {
    const cell = checkCatalogImport(body, DEPARTMENT_IMPORT_FIELDS, REQUIRED_IMPORT_FIELDS);
    const account = user.account;
    if (!account) throw new BadRequestException("Không xác định được tài khoản thực hiện.");
    const job = randomUUID();
    const started = new Date().toISOString();
    const who = { ...this.audit.contextFields(), actorId: account.employeeId ?? null, actorAccountId: account.id };
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(9092026)::text`;
        const existing = await tx.department.findMany({
          select: { id: true, code: true, name: true, parentId: true, businessUnit: true, departmentType: true, status: true }
        });
        const catalogs = await tx.departmentCatalog.findMany({ select: { id: true, kind: true, name: true, active: true }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
        const { created, createdCatalogs, results } = planDepartmentImport(body.rows, cell, existing, catalogs as CatalogItem[], body.autoCreate ?? [], randomUUID);
        for (const data of createdCatalogs) {
          await tx.departmentCatalog.create({ data: { ...data, createdById: account.id } });
          await tx.auditLog.create({ data: { ...who, action: "department_catalog.create", entityType: "DepartmentCatalog", entityId: data.id, afterValue: { ...data, importJob: job } } });
        }
        for (const data of created) {
          const department = await tx.department.create({ data, include: { parent: named, businessUnitItem: named, departmentTypeItem: named } });
          await tx.auditLog.create({
            data: { ...who, action: PREFIX + "create", entityType: "Department", entityId: department.id, afterValue: JSON.parse(JSON.stringify({ ...department, importJob: job })) }
          });
        }
        await tx.auditLog.create({
          data: { ...who, action: IMPORT_ACTION, entityType: IMPORT_ENTITY, entityId: job, afterValue: { started, fields: body.fields, columns: body.columns, rows: results } }
        });
        return { job, total: results.length, success: created.length };
      }, { timeout: 30_000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Phòng ban vừa được người khác thay đổi. Hãy import lại.");
      }
      throw error;
    }
  }

  importHistory(job?: string) {
    return readCatalogImportHistory(this.prisma, IMPORT_ACTION, IMPORT_ENTITY, DEPARTMENT_IMPORT_FIELDS, job);
  }
}
