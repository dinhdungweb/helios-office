import {assertPayrollAttendanceTemplate,payrollAttendanceTemplateOptions} from "./payroll-attendance-template-source";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { isDeepStrictEqual } from "node:util";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { writeSheet } from "../../common/import-export/spreadsheet";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PayrollFormulaError } from "./payroll-expression";
import { identifyPayrollTemplate, readPayrollSettings, suggestPayrollTemplateCode } from "./payroll-settings";
import { validatePayrollTemplateColumns } from "./payroll-template-preview";
import type { CreatePayrollTemplateDto, ExportPayrollTemplatesDto, UpdatePayrollTemplateDto } from "./payroll-templates.dto";
import { templateDefaults, type PayrollTemplateDefaultsDto } from "./payroll-template-configuration";

const summary = {
  id: true, code: true, name: true, currentVersion: true, archivedAt: true, updatedAt: true
} satisfies Prisma.PayrollTemplateSelect;

const exportColumns = [
  { key: "createdBy", header: "Người tạo", width: 24 },
  { key: "code", header: "Mã loại bảng lương", width: 20 },
  { key: "name", header: "Tên bảng lương", width: 48 },
  { key: "keyword", header: "Từ khoá đại diện", width: 24 },
  { key: "status", header: "Trạng thái" },
  { key: "departments", header: "Phòng ban áp dụng", width: 32 },
  { key: "positions", header: "Vị trí áp dụng", width: 32 },
  { key: "managers", header: "Người quản lý", width: 24 },
  { key: "followers", header: "Người theo dõi", width: 24 },
  { key: "version", header: "Phiên bản" },
  { key: "updatedAt", header: "Cập nhật" }
];

const historyActions = ["payroll_template.create", "payroll_template.update", "payroll_template.dataset.import", "payroll_template.archive", "payroll_template.activate"];

function prepareColumns(columns: CreatePayrollTemplateDto["columns"]) {
  try {
    return validatePayrollTemplateColumns(columns);
  } catch (error) {
    if (!(error instanceof PayrollFormulaError)) throw error;
    throw new BadRequestException(error.message);
  }
}

@Injectable()
export class PayrollTemplatesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly scopes: DataScopeService) {}

  async list() {
    const rows = await this.prisma.payrollTemplate.findMany({
      where: { deletedAt: null },
      orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { updatedAt: "desc" }, { id: "asc" }],
      select: { ...summary, versions: { orderBy: { number: "desc" }, take: 1, select: { configuration: true } } }
    });
    const references = await this.references(rows.map(row => templateDefaults(row.versions[0]?.configuration)));
    const logs = await this.prisma.auditLog.findMany({ where: { entityType: "PayrollTemplate", entityId: { in: rows.map(row => row.id) }, action: "payroll_template.create" },
      select: { entityId: true, actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } } });
    const creators = new Map(logs.map(row => [row.entityId, row.actorAccount?.displayName ?? row.employee?.fullName ?? null]));
    return rows.map(({ versions, ...row }) => {
      const configuration = templateDefaults(versions[0]?.configuration);
      const names = (ids: string[] | undefined, entries: { id: string; name: string }[]) => (ids ?? []).map(id => entries.find(row => row.id === id)?.name ?? id);
      const personNames = references.people.map(person => ({ id: person.id, name: person.fullName }));
      return { ...row, configuration, createdBy: creators.get(row.id) ?? null,
        departmentNames: names(configuration?.departmentIds, references.departments), positionNames: names(configuration?.positionIds, references.positions),
        managerNames: names(configuration?.managerIds, personNames), followerNames: names(configuration?.followerIds, personNames) };
    });
  }

  async export(user: AuthenticatedUser, { templateIds, fields }: ExportPayrollTemplatesDto) {
    const available = new Map((await this.list()).map(row => [row.id, row]));
    const rows = templateIds.flatMap(id => available.get(id) ?? []);
    if (rows.length !== templateIds.length) throw new NotFoundException("Có loại bảng lương không còn trong danh sách.");
    const columns = fields ? fields.map(key => exportColumns.find(column => column.key === key)!) : exportColumns.slice(0, 9);
    const body = await writeSheet("Danh sách loại bảng lương", columns, rows.map(row => {
      const scoped = row.configuration?.source === "attendance";
      return {
        createdBy: row.createdBy, code: row.code, name: row.name, keyword: row.configuration?.keyword || null,
        status: row.archivedAt ? "Không hoạt động" : "Hoạt động",
        departments: scoped ? row.departmentNames.join(", ") || "Tất cả" : null,
        positions: scoped ? row.positionNames.join(", ") || "Tất cả" : null,
        managers: row.managerNames.join(", ") || null, followers: row.followerNames.join(", ") || null,
        version: row.currentVersion, updatedAt: row.updatedAt
      };
    }));
    await this.writeAudit(this.prisma, user, "payroll_template.export", "list", null,
      { templateIds, fields: columns.map(({ key }) => key) });
    return { body, fileName: "danh-sach-loai-bang-luong.xlsx" };
  }

  async options(user: AuthenticatedUser, search = "") {
    const scope = await this.scopes.resolve(user, ["permission.payroll.manage"]);
    const access = this.scopes.employeeWhere(scope);
    const catalogAccess = scope.level === "company" ? {} : { employees: { some: access } };
    const [departments, positions, people, jobTitles, permissionGroups, templates] = await Promise.all([
      this.prisma.department.findMany({ where: { status: "active", ...catalogAccess }, select: { id: true, name: true, parentId: true }, orderBy: { name: "asc" } }),
      this.prisma.jobPosition.findMany({ where: { status: "active", ...catalogAccess }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      this.prisma.employee.findMany({ where: { AND: [access, { status: "active" }, ...(search.trim() ? [{ OR: [
        { code: { contains: search.trim().slice(0, 120), mode: "insensitive" as const } },
        { fullName: { contains: search.trim().slice(0, 120), mode: "insensitive" as const } }
      ] }] : [])] }, select: { id: true, code: true, fullName: true }, orderBy: [{ fullName: "asc" }, { id: "asc" }], take: 50 }),
      this.prisma.jobTitle.findMany({ where: { status: "active", ...catalogAccess }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      this.prisma.permissionGroup.findMany({ where: { status: { not: "archived" } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      this.prisma.payrollTemplate.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" },
        select: { name: true, versions: { orderBy: { number: "desc" }, take: 1, select: { configuration: true } } } })
    ]);
    // Keywords that SA_* formulas may name.
    const payrolls = templates.flatMap(({ name, versions }) => {
      const keyword = templateDefaults(versions[0]?.configuration)?.keyword;
      return keyword ? [{ keyword, name }] : [];
    });
    return { departments, positions, people, jobTitles, permissionGroups, payrolls, attendanceTemplates:await payrollAttendanceTemplateOptions(this.prisma,this.scopes,user) };
  }

  async codePolicy(user: AuthenticatedUser) {
    const { templateCode } = await readPayrollSettings(this.prisma);
    return { allowManual: templateCode.allowManual, pattern: templateCode.pattern, suggestion: await suggestPayrollTemplateCode(this.prisma, user, templateCode) };
  }

  async detail(id: string, version?: number) {
    const template = await this.prisma.payrollTemplate.findUnique({
      where: { id },
      select: { ...summary, deletedAt: true, versions: { orderBy: { number: "desc" }, select: { number: true, createdAt: true } } }
    });
    // Cycles still open the exact version they pinned after the template is deleted.
    if (!template || (template.deletedAt && version === undefined)) throw new NotFoundException("Không tìm thấy mẫu bảng lương.");
    const snapshot = await this.prisma.payrollTemplateVersion.findUnique({
      where: { templateId_number: { templateId: id, number: version ?? template.currentVersion } },
      select: { number: true, name: true, columns: true, configuration: true }
    });
    if (!snapshot) throw new NotFoundException("Không tìm thấy phiên bản mẫu bảng lương.");
    const configuration = templateDefaults(snapshot.configuration);
    const references = await this.references([configuration]);
    return { ...template, snapshot, ...references, activity: await this.activity(id, template.versions) };
  }

  // Versions are the source for create/update so templates saved before auditing still show them; the log adds who, imports and archiving.
  private async activity(id: string, versions: { number: number; createdAt: Date }[]) {
    const logs = await this.prisma.auditLog.findMany({
      where: { entityType: "PayrollTemplate", entityId: id, action: { in: historyActions } }, orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: { id: true, action: true, createdAt: true, afterValue: true,
        actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } }
    });
    const entries = logs.map(log => {
      const after = (log.afterValue ?? {}) as { version?: number; keyword?: string; rows?: number };
      return { id: log.id, type: log.action.replace("payroll_template.", ""), createdAt: log.createdAt,
        actor: log.actorAccount?.displayName ?? log.employee?.fullName ?? null,
        version: after.version ?? null, keyword: after.keyword ?? null, rows: after.rows ?? null };
    });
    const recorded = new Set(entries.filter(({ type }) => type === "create" || type === "update").map(({ version }) => version));
    const unrecorded = versions.filter(({ number }) => !recorded.has(number)).map(({ number, createdAt }) => ({
      id: `version-${number}`, type: number === 1 ? "create" : "update", createdAt, actor: null, version: number, keyword: null, rows: null
    }));
    return [...entries, ...unrecorded].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  }

  private async references(configurations: (PayrollTemplateDefaultsDto | null)[]) {
    const viewers = (type: string) => configurations.flatMap(row => row?.viewerRules?.flatMap(rule => rule.subjects.filter(subject => subject.type === type).map(subject => subject.id)) ?? []);
    const ids = (key: "managerIds" | "followerIds" | "departmentIds" | "positionIds") => [...new Set([
      ...configurations.flatMap(row => row?.[key] ?? []), ...viewers(key === "departmentIds" ? "department" : key === "positionIds" ? "position" : "employee")])];
    const attendanceIds=[...new Set(configurations.flatMap(row=>row?.attendanceTemplateId?[row.attendanceTemplateId]:[]))];
    const [departments, positions, people, jobTitles, permissionGroups] = await Promise.all([
      this.prisma.department.findMany({ where: { id: { in: ids("departmentIds") } }, select: { id: true, name: true } }),
      this.prisma.jobPosition.findMany({ where: { id: { in: ids("positionIds") } }, select: { id: true, name: true } }),
      this.prisma.employee.findMany({ where: { id: { in: [...new Set([...ids("managerIds"), ...ids("followerIds")])] } }, select: { id: true, code: true, fullName: true } }),
      viewers("jobTitle").length ? this.prisma.jobTitle.findMany({ where: { id: { in: viewers("jobTitle") } }, select: { id: true, name: true } }) : [],
      viewers("permissionGroup").length ? this.prisma.permissionGroup.findMany({ where: { id: { in: viewers("permissionGroup") } }, select: { id: true, name: true } }) : []
    ]);
    return { departments, positions, people, jobTitles, permissionGroups,attendanceTemplates:attendanceIds.length?await this.prisma.attendanceTemplate.findMany({where:{id:{in:attendanceIds}},select:{id:true,name:true}}):[] };
  }

  async create(user: AuthenticatedUser, input: CreatePayrollTemplateDto) {
    const name = input.name.trim();
    const columns = prepareColumns(input.columns);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const configuration = await this.prepareConfiguration(tx, user, input.configuration);
        const code = await identifyPayrollTemplate(tx, user, input.code);
        const template = await tx.payrollTemplate.create({
          data: {
            code, name,
            versions: { create: { number: 1, name, columns, ...(configuration && { configuration }) } }
          },
          select: summary
        });
        await this.writeAudit(tx, user, "payroll_template.create", template.id, null, { version: 1, archived: false });
        return template;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const code = input.code?.toUpperCase();
        const existing = code ? await this.prisma.payrollTemplate.findUnique({ where: { code }, select: { name: true, deletedAt: true } }) : null;
        throw new ConflictException(existing && !existing.deletedAt ? `Mã loại bảng lương ${code} đã được sử dụng cho ${existing.name}` : "Mã loại bảng lương đã tồn tại.");
      }
      throw error;
    }
  }

  async update(user: AuthenticatedUser, id: string, input: UpdatePayrollTemplateDto) {
    const name = input.name.trim();
    const columns = prepareColumns(input.columns);
    return this.prisma.$transaction(async (tx) => {
      // Inactive templates stay editable, like on Trial.
      const template = await this.expectedVersion(tx, id, input.expectedVersion);
      const archived = input.active === undefined ? Boolean(template.archivedAt) : !input.active;
      const statusChanged = archived !== Boolean(template.archivedAt);
      const current = await tx.payrollTemplateVersion.findUniqueOrThrow({
        where: { templateId_number: { templateId: id, number: template.currentVersion } }
      });
      const configuration = input.configuration === undefined ? current.configuration
        : await this.prepareConfiguration(tx, user, { ...templateDefaults(current.configuration), ...input.configuration });
      const unchanged = name === current.name && isDeepStrictEqual(columns, current.columns) && isDeepStrictEqual(configuration, current.configuration);
      if (unchanged && !statusChanged) return template;
      const number = unchanged ? template.currentVersion : template.currentVersion + 1;
      const result = await tx.payrollTemplate.updateMany({
        where: { id, currentVersion: input.expectedVersion, archivedAt: template.archivedAt, deletedAt: null },
        data: { name, currentVersion: number, ...(statusChanged && { archivedAt: archived ? new Date() : null }) }
      });
      if (!result.count) throw new ConflictException("Mẫu đã thay đổi. Hãy tải bản mới nhất rồi sửa lại.");
      const before = Boolean(template.archivedAt);
      if (!unchanged) {
        await tx.payrollTemplateVersion.create({ data: { templateId: id, number, name, columns, configuration: configuration ?? Prisma.DbNull } });
        await this.writeAudit(tx, user, "payroll_template.update", id,
          { version: input.expectedVersion, archived: before }, { version: number, archived: before });
      }
      if (statusChanged) {
        await this.writeAudit(tx, user, archived ? "payroll_template.archive" : "payroll_template.activate", id,
          { version: number, archived: before }, { version: number, archived });
      }
      return tx.payrollTemplate.findUniqueOrThrow({ where: { id }, select: summary });
    });
  }

  private async prepareConfiguration(tx: Prisma.TransactionClient, user: AuthenticatedUser, input?: PayrollTemplateDefaultsDto) {
    if (!input) return null;
    if(input.source==="attendance"&&input.attendanceTemplateId)await assertPayrollAttendanceTemplate(tx,this.scopes,user,input.attendanceTemplateId);
    const scope = await this.scopes.resolve(user, ["permission.payroll.manage"]);
    const access = this.scopes.employeeWhere(scope);
    const catalogAccess = scope.level === "company" ? {} : { employees: { some: access } };
    const viewerIds = (type: string) => input.viewerRules?.flatMap(rule => rule.subjects.filter(subject => subject.type === type).map(subject => subject.id)) ?? [];
    const departmentIds = [...new Set([...input.departmentIds, ...viewerIds("department")])], positionIds = [...new Set([...input.positionIds, ...viewerIds("position")])];
    const peopleIds = [...new Set([...input.managerIds, ...input.followerIds, ...viewerIds("employee")])];
    const titles = [...new Set(viewerIds("jobTitle"))], groups = [...new Set(viewerIds("permissionGroup"))];
    const [departments, positions, people, jobTitles, permissionGroups] = await Promise.all([
      tx.department.count({ where: { id: { in: departmentIds }, status: "active", ...catalogAccess } }),
      tx.jobPosition.count({ where: { id: { in: positionIds }, status: "active", ...catalogAccess } }),
      tx.employee.count({ where: { AND: [access, { id: { in: peopleIds }, status: "active" }] } }),
      titles.length ? tx.jobTitle.count({ where: { id: { in: titles }, status: "active", ...catalogAccess } }) : 0,
      groups.length ? tx.permissionGroup.count({ where: { id: { in: groups }, status: { not: "archived" } } }) : 0
    ]);
    if (departments !== departmentIds.length || positions !== positionIds.length || people !== peopleIds.length || jobTitles !== titles.length || permissionGroups !== groups.length) {
      throw new BadRequestException("Phòng ban, vị trí hoặc nhân sự không còn hoạt động hoặc nằm ngoài phạm vi quản lý lương.");
    }
    const { autoCreate, viewerRules, ...settings } = input;
    return { ...settings, ...(autoCreate && { autoCreate: { mode: autoCreate.mode, month: autoCreate.month,
      ...(autoCreate.mode === "day" && { day: autoCreate.day }) } }),
      ...(viewerRules && { viewerRules: viewerRules.filter(rule => rule.subjects.length).map(rule => ({ scope: rule.scope, subjects: rule.subjects.map(subject => ({ type: subject.type, id: subject.id })) })) }),
      keyword: input.keyword.trim().toUpperCase(), description: input.description.trim(),
      payrollMethod: input.payrollMethod ?? "day_work" } as Prisma.InputJsonObject;
  }

  archive(user: AuthenticatedUser, id: string, expectedVersion: number) {
    return this.prisma.$transaction(async (tx) => {
      await this.activeVersion(tx, id, expectedVersion);
      const result = await tx.payrollTemplate.updateMany({
        where: { id, currentVersion: expectedVersion, archivedAt: null },
        data: { archivedAt: new Date() }
      });
      if (!result.count) throw new ConflictException("Mẫu đã thay đổi. Hãy tải bản mới nhất rồi thử lại.");
      await this.writeAudit(tx, user, "payroll_template.archive", id,
        { version: expectedVersion, archived: false }, { version: expectedVersion, archived: true });
      return tx.payrollTemplate.findUniqueOrThrow({ where: { id }, select: summary });
    });
  }

  async setStatus(user: AuthenticatedUser, ids: string[], active: boolean) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await this.existing(tx, ids);
      const changed = rows.filter(row => Boolean(row.archivedAt) === active);
      await tx.payrollTemplate.updateMany({ where: { id: { in: changed.map(row => row.id) }, deletedAt: null }, data: { archivedAt: active ? null : new Date() } });
      for (const row of changed) {
        await this.writeAudit(tx, user, active ? "payroll_template.activate" : "payroll_template.archive", row.id,
          { version: row.currentVersion, archived: active }, { version: row.currentVersion, archived: !active });
      }
      return { count: changed.length };
    });
  }

  async remove(user: AuthenticatedUser, ids: string[]) {
    return this.prisma.$transaction(async (tx) => {
      const rows = await this.existing(tx, ids);
      const now = new Date();
      for (const row of rows) {
        await tx.payrollTemplate.update({ where: { id: row.id }, data: { deletedAt: now, archivedAt: row.archivedAt ?? now } });
        await this.writeAudit(tx, user, "payroll_template.delete", row.id,
          { version: row.currentVersion, archived: Boolean(row.archivedAt) }, { version: row.currentVersion, deleted: true });
      }
      return { count: rows.length };
    });
  }

  private async existing(tx: Prisma.TransactionClient, ids: string[]) {
    // Lock in a fixed order so a concurrent cycle or edit sees one consistent state.
    await tx.$queryRaw`SELECT "id" FROM "PayrollTemplate" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
    const rows = await tx.payrollTemplate.findMany({ where: { id: { in: ids }, deletedAt: null }, select: { id: true, currentVersion: true, archivedAt: true } });
    if (rows.length !== ids.length) throw new NotFoundException("Có loại bảng lương không còn trong danh sách.");
    return rows;
  }

  private async activeVersion(tx: Prisma.TransactionClient, id: string, expectedVersion: number) {
    const template = await this.expectedVersion(tx, id, expectedVersion);
    if (template.archivedAt) throw new ConflictException("Mẫu bảng lương đã ngừng sử dụng.");
    return template;
  }

  private async expectedVersion(tx: Prisma.TransactionClient, id: string, expectedVersion: number) {
    const template = await tx.payrollTemplate.findUnique({ where: { id, deletedAt: null }, select: summary });
    if (!template) throw new NotFoundException("Không tìm thấy mẫu bảng lương.");
    if (template.currentVersion !== expectedVersion) {
      throw new ConflictException("Mẫu đã thay đổi. Hãy tải bản mới nhất rồi thử lại.");
    }
    return template;
  }

  private async writeAudit(
    tx: Prisma.TransactionClient, user: AuthenticatedUser, action: string, id: string,
    before: Prisma.InputJsonObject | null, after: Prisma.InputJsonObject
  ) {
    await tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId, actorAccountId: user.account?.id,
        action, entityType: "PayrollTemplate", entityId: id,
        beforeValue: before ?? Prisma.DbNull, afterValue: after
      }
    });
  }
}
