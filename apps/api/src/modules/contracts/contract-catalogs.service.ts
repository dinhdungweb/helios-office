import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser, AuthenticatedUserAccount } from "../auth/auth.types";
import { gradeUploadName } from "../salary-profiles/salary-grade-workbook";
import { SALARY_MANAGE_PERMISSIONS } from "../salary-profiles/salary-profiles.service";
import {
  type CatalogData, CatalogIndex, assertRemovable, catalogHistory, catalogSelect, componentSettings, lockComponentCatalog, showCatalogRow
} from "./contract-catalog-rules";
import { type CatalogResult, catalogFields, catalogInput, readCatalogWorkbook, writeCatalogWorkbook } from "./contract-catalog-workbook";
import type { CatalogImport, CatalogItemInput, CatalogKind, CatalogUpdate, CatalogVersion } from "./contract-catalogs.dto";

const historyFields = {
  id: true, fileName: true, createdBy: true, createdAt: true, finishedAt: true, total: true, imported: true, failed: true, skipped: true
} satisfies Prisma.ContractCatalogImportSelect;
const changed = () => new ConflictException("Danh mục đã thay đổi. Vui lòng tải lại.");
const inUse = () => new ConflictException("Khoản đã được sử dụng. Có thể chuyển sang Không hoạt động thay vì xóa.");
type Tx = Prisma.TransactionClient;

@Injectable()
export class ContractCatalogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: DataScopeService,
    private readonly pii: PiiCipherService,
    private readonly audit: AuditService
  ) {}

  private async manager({ account }: AuthenticatedUser) {
    if (!account || account.accountStatus !== "active" || (account.adminRole !== "system_admin" &&
      !(await this.scope.grantsFor(account.id, SALARY_MANAGE_PERMISSIONS)).some(g => g.scope === "company"))) {
      throw new ForbiddenException("Cần quyền quản lý lương toàn công ty để cấu hình danh mục.");
    }
    return account;
  }

  private actor(account: AuthenticatedUserAccount) {
    return { ...this.audit.contextFields(), actorId: account.employeeId, actorAccountId: account.id };
  }

  private async change<T>(run: (tx: Tx) => Promise<T>) {
    try {
      return await this.prisma.$transaction(async tx => {
        // Reserve generated allowance codes and normalized formula keys for
        // both kinds in one namespace, including all rows of an Excel upload.
        await lockComponentCatalog(tx);
        return run(tx);
      }, { timeout: 30_000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2003") throw inUse();
        if (["P2002", "P2025", "P2034"].includes(error.code)) throw changed();
      }
      throw error;
    }
  }

  private async index(tx: Tx, exceptId?: string) {
    return CatalogIndex.load(tx, exceptId);
  }

  private async read(account: AuthenticatedUserAccount, kind: CatalogKind, action: "list" | "export", ids?: string[]) {
    const rows = await this.prisma.salaryComponent.findMany({
      where: { kind, id: ids ? { in: ids } : undefined }, select: catalogSelect,
      orderBy: [{ createdAt: "asc" }, { catalogNumber: "asc" }]
    });
    if (ids && rows.length !== ids.length) throw changed();
    const items = rows.map(row => showCatalogRow(row, this.pii));
    await this.prisma.auditLog.create({
      data: {
        ...this.actor(account), action: "contract_catalog." + action, entityType: "SalaryComponent", entityId: kind,
        afterValue: { count: items.length }
      }
    });
    return items;
  }

  async list(user: AuthenticatedUser, kind: CatalogKind) {
    const account = await this.manager(user);
    return { items: await this.read(account, kind, "list") };
  }

  async exportWorkbook(user: AuthenticatedUser, kind: CatalogKind, ids?: string[]) {
    const account = await this.manager(user);
    return writeCatalogWorkbook(kind, await this.read(account, kind, "export", ids));
  }

  private async insert(tx: Tx, account: AuthenticatedUserAccount, items: CatalogData[], importId?: string) {
    if (!items.length) return [];
    const inserted = await tx.salaryComponent.createManyAndReturn({
      data: items.map(({ name, code, kind, taxable, status }) => ({
        name, code, kind, taxable: taxable ?? (kind === "salary"), status,
        archivedAt: status === "archived" ? new Date() : null, createdById: account.employeeId
      })),
      select: { id: true, code: true, updatedAt: true, catalogNumber: true }
    });
    // PostgreSQL does not guarantee the order of RETURNING. Join by unique
    // code so the encrypted amount is always attached to the correct entry.
    const byCode = new Map(inserted.map(row => [row.code, row]));
    const created = items.map(item => ({ ...item, ...byCode.get(item.code)!, used: false, system: false }));
    await tx.contractComponentSettings.createMany({
      data: created.map(item => ({ id: item.id, ...componentSettings(item, this.pii) }))
    });
    const actor = this.actor(account);
    await tx.auditLog.createMany({
      data: created.map(({ id, kind, status }) => ({
        ...actor, action: "salary_component.create", entityType: "SalaryComponent", entityId: id,
        afterValue: { kind, status, importId }
      }))
    });
    return created.map(({ displayCode, ...item }) => ({ ...item, code: displayCode ?? item.code }));
  }

  async create(user: AuthenticatedUser, kind: CatalogKind, input: CatalogItemInput[]) {
    const account = await this.manager(user);
    return this.change(async tx => {
      const index = await this.index(tx);
      const items = await this.insert(tx, account, input.map(row => index.prepare(kind, row)));
      return { items };
    });
  }

  private async lockedRows(tx: Tx, kind: CatalogKind, versions: CatalogVersion[]) {
    const expected = new Map(versions.map(v => [v.id, v.updatedAt]));
    const ids = [...expected.keys()];
    // FOR UPDATE conflicts with the FK key-share lock of salary profile and
    // employee role lines. Count references only after obtaining these locks.
    await tx.$queryRaw`SELECT "id" FROM "SalaryComponent" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`;
    const rows = await tx.salaryComponent.findMany({ where: { kind, id: { in: ids } }, select: catalogSelect });
    if (rows.length !== versions.length) throw new NotFoundException("Không tìm thấy khoản trong danh mục.");
    if (rows.some(row => expected.get(row.id) !== row.updatedAt.toISOString())) throw changed();
    return rows;
  }

  async update(user: AuthenticatedUser, kind: CatalogKind, id: string, input: CatalogUpdate) {
    const account = await this.manager(user);
    return this.change(async tx => {
      const [before] = await this.lockedRows(tx, kind, [{ id, updatedAt: input.updatedAt }]);
      const index = await this.index(tx, id);
      const row = index.prepare(kind, input, showCatalogRow(before, this.pii), before.code);
      const appended = (input.append ?? []).map(item => index.prepare(kind, item));
      // A status change alone must not claim an existing PY-05 component
      // or re-encrypt its defaults. Only persist fields actually requested.
      const fields = input.amount !== undefined || input.taxable !== undefined || input.unit !== undefined ||
        (before.contractSettings?.displayCode ?? null) !== (row.displayCode ?? null)
        ? componentSettings(row, this.pii) : null;
      const updated = await tx.salaryComponent.update({
        where: { id, updatedAt: before.updatedAt },
        data: {
          ...(before.code !== row.code && { code: row.code }),
          ...(before.name !== row.name && { name: row.name }),
          ...(before.status !== row.status && { status: row.status }),
          archivedAt: before.status === row.status ? undefined : row.status === "archived" ? new Date() : null,
          taxable: kind === "allowance" && input.taxable !== undefined ? row.taxable ?? false : undefined,
          updatedAt: new Date(Math.max(Date.now(), before.updatedAt.getTime() + 1)),
          ...(fields && { contractSettings: { upsert: { create: fields, update: fields } } })
        },
        select: catalogSelect
      });
      await this.insert(tx, account, appended);
      await tx.auditLog.create({ data: {
        ...this.actor(account), action: "salary_component.update", entityType: "SalaryComponent", entityId: id,
        beforeValue: { kind, status: before.status }, afterValue: { kind, status: row.status, appended: appended.length }
      } });
      return showCatalogRow(updated, this.pii);
    });
  }

  async remove(user: AuthenticatedUser, kind: CatalogKind, versions: CatalogVersion[]) {
    const account = await this.manager(user);
    return this.change(async tx => {
      const rows = await this.lockedRows(tx, kind, versions);
      rows.forEach(assertRemovable);
      const deleted = await tx.salaryComponent.deleteMany({ where: { kind, id: { in: rows.map(row => row.id) } } });
      if (deleted.count !== rows.length) throw changed();
      const actor = this.actor(account);
      await tx.auditLog.createMany({ data: rows.map(({ id, status }) => ({
        ...actor, action: "salary_component.delete", entityType: "SalaryComponent", entityId: id,
        beforeValue: { kind, status }
      })) });
      return deleted;
    });
  }

  async importWorkbook(user: AuthenticatedUser, kind: CatalogKind, input: CatalogImport, file?: Express.Multer.File) {
    const account = await this.manager(user);
    const createdAt = new Date();
    const { fields, rows: sheet } = await readCatalogWorkbook(kind, input, file);
    const fileName = gradeUploadName(file!.originalname);
    return this.change(async tx => {
      const index = await this.index(tx);
      const items: CatalogData[] = [];
      let skipped = 0;
      const rows: CatalogResult[] = sheet.map(line => {
        const { row, values } = line;
        try {
          items.push(index.prepare(kind, catalogInput(kind, line)));
          return { row, values, status: "success", messages: [] };
        } catch (error) {
          if (error instanceof ConflictException) {
            skipped++;
            const reason = kind === "salary"
              ? "Mã hoặc từ khóa tính lương đã được sử dụng. Hãy chọn mã khác. Dòng này không ghi đè dữ liệu cũ."
              : error.message + " Dòng này không ghi đè dữ liệu cũ.";
            return { row, values, status: "skipped", messages: [reason] };
          }
          if (!(error instanceof BadRequestException)) throw error;
          return { row, values, status: "error", messages: [error.message] };
        }
      });
      const counts = { total: rows.length, imported: items.length, failed: rows.length - items.length - skipped, skipped };
      const summary = { ...counts, createdAt, finishedAt: new Date(), createdBy: account.displayName, fileName };
      const { id } = await tx.contractCatalogImport.create({
        data: {
          ...summary, kind, createdById: account.id, payload: this.pii.encrypt(JSON.stringify({ fields, rows }), catalogHistory)
        }, select: { id: true }
      });
      await this.insert(tx, account, items, id);
      await tx.auditLog.create({
        data: {
          ...this.actor(account), action: "contract_catalog.import", entityType: "ContractCatalogImport", entityId: id,
          afterValue: { kind, ...counts }
        }
      });
      return { id, ...summary, fields, rows };
    });
  }

  async history(user: AuthenticatedUser, kind: CatalogKind) {
    await this.manager(user);
    const items = await this.prisma.contractCatalogImport.findMany({
      where: { kind }, select: historyFields, orderBy: [{ createdAt: "desc" }, { id: "asc" }]
    });
    return { items };
  }

  async detail(user: AuthenticatedUser, kind: CatalogKind, id: string) {
    const account = await this.manager(user);
    const record = await this.prisma.contractCatalogImport.findFirst({
      where: { kind, id }, select: { ...historyFields, payload: true }
    });
    if (!record) throw new NotFoundException("Không tìm thấy lịch sử import.");
    const { payload, ...summary } = record;
    // Older imports stored a plain array of rows in the full catalog order.
    // New ones retain the selected fields, even if a mapped column was blank.
    const detail = JSON.parse(this.pii.decrypt(payload, catalogHistory)) as CatalogResult[] | { fields: string[]; rows: CatalogResult[] };
    const { fields, rows } = Array.isArray(detail) ? { fields: catalogFields(kind), rows: detail } : detail;
    await this.prisma.auditLog.create({
      data: {
        ...this.actor(account), action: "contract_catalog.import_view", entityType: "ContractCatalogImport", entityId: id
      }
    });
    return { ...summary, fields, rows };
  }
}
