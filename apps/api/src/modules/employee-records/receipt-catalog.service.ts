import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { AuditService } from "../../common/audit/audit.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { randomUUID } from "node:crypto";
import {
  catalogHistoryWhere,
  catalogImportStatus,
  checkCatalogImport,
  readCatalogHistory,
  readCatalogImportHistory,
  type CatalogHistoryQuery,
  type CatalogImportBody,
} from "./personnel-catalog";

export const RECEIPT_IMPORT_FIELDS = ["Thủ tục tiếp nhận", "Trạng thái", "Đính kèm"] as const;
const PREFIX = "employee_receipt.",
  LABELS = [
    ["name", "Thủ tục tiếp nhận"],
    ["active", "Trạng thái"],
    ["attachment", "Đính kèm"],
  ] as const;

@Injectable()
export class ReceiptCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly audit: AuditService,
  ) {}
  private async canManage(user: AuthenticatedUser) {
    return (
      user.account?.adminRole === "system_admin" ||
      Boolean(
        user.account?.id &&
        (await this.scopes.grantsFor(user.account.id, EMPLOYEE_MANAGE_KEYS)).some(
          (grant) => grant.scope === "company",
        ),
      )
    );
  }
  async list(user: AuthenticatedUser, includeInactive = false) {
    if (includeInactive) await this.writer(user);
    const items = await this.prisma.employeeReceipt.findMany({
      where: includeInactive ? {} : { active: true },
      select: {
        id: true,
        code: true,
        attachment: true,
        name: true,
        active: true,
        version: true,
        createdById: true,
        createdAt: true,
      },
      orderBy: includeInactive ? [{ createdAt: "asc" }, { id: "asc" }] : [{ name: "asc" }, { id: "asc" }],
    });
    // Trial order for procedures seeded in a single migration (same creation timestamp).
    const seedOrder = [20, 19, 14, 4, 10, 1, 2, 3, 5, 6, 18, 22];
    items.sort(
      (a, b) =>
        a.createdAt.getTime() - b.createdAt.getTime() ||
        (seedOrder.includes(a.code) ? seedOrder.indexOf(a.code) : a.code) -
          (seedOrder.includes(b.code) ? seedOrder.indexOf(b.code) : b.code),
    );
    const creators = includeInactive
      ? await this.prisma.userAccount.findMany({
          where: {
            id: { in: [...new Set(items.flatMap((item) => (item.createdById ? [item.createdById] : [])))] },
          },
          select: { id: true, displayName: true },
        })
      : [];
    return {
      policy: await this.prisma.employeeReceiptPolicy.findUniqueOrThrow({ where: { id: "default" } }),
      items: items.map(({ createdById, ...item }) => ({
        ...item,
        creatorName: creators.find((creator) => creator.id === createdById)?.displayName ?? null,
      })),
      canManage: await this.canManage(user),
    };
  }
  private name(raw: string) {
    const value = raw.trim();
    if (!value || value.length > 200)
      throw new BadRequestException("Nhập tên thủ tục tiếp nhận từ 1 đến 200 ký tự.");
    return value;
  }
  async policy(user: AuthenticatedUser, dto: { autoComplete: boolean; version: number }) {
    await this.writer(user);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(46281226)::text`;
      const before = await tx.employeeReceiptPolicy.findUniqueOrThrow({ where: { id: "default" } });
      const result = await tx.employeeReceiptPolicy.updateMany({
        where: { id: "default", version: dto.version },
        data: { autoComplete: dto.autoComplete, version: { increment: 1 } },
      });
      if (!result.count) throw new ConflictException("Cài đặt đã thay đổi, vui lòng tải lại.");
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId: user.account!.employeeId ?? null,
          actorAccountId: user.account!.id,
          action: PREFIX + "policy",
          entityType: "EmployeeReceiptPolicy",
          entityId: "default",
          beforeValue: before,
          afterValue: { autoComplete: dto.autoComplete },
        },
      });
      return { autoComplete: dto.autoComplete, version: dto.version + 1 };
    });
  }
  async update(
    user: AuthenticatedUser,
    id: string,
    dto: { version: number; name?: string; attachment?: boolean; active?: boolean },
  ) {
    if (!(await this.canManage(user)))
      throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để sửa thủ tục tiếp nhận.");
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(46281226)::text`;
        const before = await tx.employeeReceipt.findUnique({ where: { id } });
        if (!before) throw new NotFoundException("Không tìm thấy thủ tục tiếp nhận.");
        if (before.version !== dto.version)
          throw new ConflictException("Danh mục đã thay đổi. Tải lại trước khi sửa.");
        const name = dto.name === undefined ? before.name : this.name(dto.name);
        if (await tx.employeeReceipt.findFirst({ where: { name, id: { not: id } } }))
          throw new ConflictException("Thủ tục tiếp nhận đã có.");
        const row = await tx.employeeReceipt.update({
          where: { id, version: dto.version },
          data: { name, attachment: dto.attachment, active: dto.active, version: { increment: 1 } },
        });
        const safe = (v: { name: string; attachment: boolean; active: boolean; version: number }) => ({
          name: v.name,
          attachment: v.attachment,
          active: v.active,
          version: v.version,
        });
        const action = before.active !== row.active && before.name === row.name ? "status" : "update";
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId: user.account?.employeeId ?? null,
            actorAccountId: user.account!.id,
            action: PREFIX + action,
            entityType: "EmployeeReceipt",
            entityId: id,
            beforeValue: safe(before),
            afterValue: safe(row),
          },
        });
        return row;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  private async writer(user: AuthenticatedUser) {
    if (!user.account || !(await this.canManage(user)))
      throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để cấu hình thủ tục tiếp nhận.");
  }
  async createMany(user: AuthenticatedUser, raw: { name: string; attachment: boolean }[]) {
    await this.writer(user);
    const names = raw.map((row) => this.name(row.name));
    if (!names.length || names.length > 100 || new Set(names).size !== names.length)
      throw new BadRequestException("Nhập từ 1 đến 100 thủ tục tiếp nhận, không trùng tên.");
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(46281226)::text`;
      if (await tx.employeeReceipt.findFirst({ where: { name: { in: names } } }))
        throw new ConflictException("Thủ tục tiếp nhận đã có.");
      const items = [];
      for (const [index, name] of names.entries()) {
        const row = await tx.employeeReceipt.create({
          data: { name, attachment: raw[index].attachment, createdById: user.account!.id },
        });
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId: user.account!.employeeId ?? null,
            actorAccountId: user.account!.id,
            action: PREFIX + "create",
            entityType: "EmployeeReceipt",
            entityId: row.id,
            afterValue: { name: row.name, attachment: row.attachment, active: row.active },
          },
        });
        items.push(row);
      }
      return { items };
    });
  }
  async remove(user: AuthenticatedUser, id: string, version: number) {
    await this.removeMany(user, [{ id, version }]);
    return { id };
  }
  async removeMany(user: AuthenticatedUser, items: { id: string; version: number }[]) {
    await this.writer(user);
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(46281226)::text`;
      for (const { id, version } of items) {
        await tx.$queryRaw`SELECT "id" FROM "EmployeeReceipt" WHERE "id"=${id} FOR UPDATE`;
        const before = await tx.employeeReceipt.findUnique({ where: { id } });
        if (!before) throw new NotFoundException("Không tìm thấy thủ tục tiếp nhận.");
        if (before.version !== version)
          throw new ConflictException("Danh mục đã thay đổi. Tải lại trước khi xóa.");
        const used = await tx.employee.findFirst({
          where: {
            OR: [
              { profileData: { path: ["onboardingItem" + before.code], equals: true } },
              { profileData: { path: ["onboardingItem" + before.code], equals: "on" } },
              { profileData: { path: ["onboardingDate" + before.code], not: Prisma.AnyNull } },
              { profileData: { path: ["onboardingFile" + before.code], not: Prisma.AnyNull } },
              { documents: { some: { fieldName: "onboardingFile" + before.code } } },
            ],
          },
          select: { id: true },
        });
        if (used) throw new ConflictException(before.name + " đã được sử dụng. Hãy chuyển sang Không hoạt động.");
        await tx.employeeReceipt.delete({ where: { id, version } });
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId: user.account!.employeeId ?? null,
            actorAccountId: user.account!.id,
            action: PREFIX + "delete",
            entityType: "EmployeeReceipt",
            entityId: id,
            beforeValue: { name: before.name, active: before.active, version: before.version },
          },
        });
      }
      return { count: items.length };
    });
  }
  async history(user: AuthenticatedUser, id: string, query: CatalogHistoryQuery) {
    await this.writer(user);
    if (!(await this.prisma.employeeReceipt.findUnique({ where: { id }, select: { id: true } })))
      throw new NotFoundException("Không tìm thấy thủ tục tiếp nhận.");
    return readCatalogHistory(
      this.prisma,
      catalogHistoryWhere("EmployeeReceipt", PREFIX, id, query),
      PREFIX,
      LABELS,
      query.page,
    );
  }
  async importTypes(user: AuthenticatedUser, body: CatalogImportBody) {
    await this.writer(user);
    const cell = checkCatalogImport(body, RECEIPT_IMPORT_FIELDS, [0]),
      job = randomUUID(),
      started = new Date().toISOString();
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(46281226)::text`;
      const taken = new Set(
        (await tx.employeeReceipt.findMany({ select: { name: true } })).map((row) => row.name),
      );
      const results: { cells: string[]; error?: string }[] = [];
      for (const row of body.rows) {
        try {
          const name = this.name(cell(row, 0)),
            active = catalogImportStatus(cell(row, 1));
          if (taken.has(name)) throw new ConflictException("Thủ tục tiếp nhận đã có.");
          const flag = cell(row, 2).toLowerCase().trim();
          if (!["", "có", "không", "có đính kèm", "không đính kèm", "1", "0"].includes(flag))
            throw new BadRequestException("Đính kèm phải là Có hoặc Không.");
          const attachment = ["có", "có đính kèm", "1"].includes(flag);
          const created = await tx.employeeReceipt.create({
            data: { name, active, attachment, createdById: user.account!.id },
          });
          taken.add(name);
          await tx.auditLog.create({
            data: {
              ...this.audit.contextFields(),
              actorId: user.account!.employeeId ?? null,
              actorAccountId: user.account!.id,
              action: PREFIX + "create",
              entityType: "EmployeeReceipt",
              entityId: created.id,
              afterValue: { name: created.name, active: created.active, attachment, importJob: job },
            },
          });
          results.push({ cells: row.cells });
        } catch (error) {
          if (!(error instanceof BadRequestException || error instanceof ConflictException)) throw error;
          results.push({
            cells: row.cells,
            error: error instanceof Error ? error.message : "Dữ liệu không hợp lệ.",
          });
        }
      }
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId: user.account!.employeeId ?? null,
          actorAccountId: user.account!.id,
          action: PREFIX + "import",
          entityType: "EmployeeReceiptImport",
          entityId: job,
          afterValue: { started, fields: body.fields, columns: body.columns, rows: results },
        },
      });
      return { job, total: results.length, success: results.filter((row) => !row.error).length };
    });
  }
  async importHistory(user: AuthenticatedUser, job?: string) {
    await this.writer(user);
    return readCatalogImportHistory(
      this.prisma,
      PREFIX + "import",
      "EmployeeReceiptImport",
      RECEIPT_IMPORT_FIELDS,
      job,
    );
  }
}
