import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { RestoreDepartmentDto } from "./employees.dto";

const include = {
  parent: { select: { id: true, name: true } },
  businessUnitItem: { select: { id: true, name: true } },
  departmentTypeItem: { select: { id: true, name: true } }
} as const;
// Siblings in the order the directory shows them.
export const DEPARTMENT_ORDER = [{ sortOrder: "asc" }, { code: "asc" }] satisfies Prisma.DepartmentOrderByWithRelationInput[];

type Tx = Prisma.TransactionClient;

// The pg driver adapter reports the columns under meta.driverAdapterError instead of meta.target.
export function violatesUnique(error: Prisma.PrismaClientKnownRequestError, column: string) {
  const adapter = error.meta?.driverAdapterError as { cause?: { constraint?: unknown } } | undefined;
  return JSON.stringify([error.meta?.target, adapter?.cause?.constraint]).includes(column);
}

// HR-09: Up, Down, Đóng, Khôi phục and Xóa of a department, following 1Office Trial.
@Injectable()
export class DepartmentStructureService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  // Swaps with the neighbour under the same parent. At either end nothing happens, as on 1Office.
  move(user: AuthenticatedUser, id: string, direction: "up" | "down") {
    return this.change(user, id, async (tx, before, log) => {
      if (before.status !== "active") throw new ConflictException("Phòng ban đã đóng, hãy khôi phục trước.");
      const siblings = await tx.department.findMany({
        where: { parentId: before.parentId, status: "active" }, orderBy: DEPARTMENT_ORDER, select: { id: true, sortOrder: true }
      });
      const from = siblings.findIndex((sibling) => sibling.id === id);
      const to = direction === "up" ? from - 1 : from + 1;
      if (!siblings[to]) return { id, moved: false };
      [siblings[from], siblings[to]] = [siblings[to], siblings[from]];
      for (const [index, sibling] of siblings.entries()) {
        if (sibling.sortOrder !== index + 1) await tx.department.update({ where: { id: sibling.id }, data: { sortOrder: index + 1 } });
      }
      await log("move", { ...before, position: from + 1 }, { ...before, position: to + 1 });
      return { id, moved: true };
    });
  }

  archive(user: AuthenticatedUser, id: string) {
    return this.change(user, id, async (tx, before, log) => {
      if (before.status === "archived") return before;
      await this.assertRemovable(tx, before, "đóng");
      await this.liftChildren(tx, before, log, "active");
      const after = await tx.department.update({ where: { id }, data: { status: "archived", archivedAt: new Date() }, include });
      await log("archive", before, after);
      return after;
    });
  }

  restore(user: AuthenticatedUser, id: string, dto: RestoreDepartmentDto) {
    return this.change(user, id, async (tx, before, log) => {
      if (before.status === "active") return before;
      const code = dto.code?.trim();
      const parentId = dto.parentId === undefined ? before.parentId : dto.parentId || null;
      if (parentId) {
        if (parentId === id) throw new BadRequestException("Phòng ban không thể thuộc chính nó.");
        const parent = await tx.department.findUnique({ where: { id: parentId }, select: { status: true } });
        if (parent?.status !== "active") throw new ConflictException("Phòng ban cha không còn hoạt động, hãy chọn phòng ban khác.");
      }
      const after = await tx.department.update({ where: { id }, data: { status: "active", archivedAt: null, parentId, ...(code ? { code } : {}) }, include });
      await log("restore", before, after);
      return after;
    });
  }

  remove(user: AuthenticatedUser, id: string) {
    return this.change(user, id, async (tx, before, log) => {
      await this.assertRemovable(tx, before, "xóa");
      await this.liftChildren(tx, before, log);
      await tx.department.delete({ where: { id } });
      await log("delete", before, null);
      return { id, deleted: true };
    });
  }

  private async assertRemovable(tx: Tx, department: { id: string; name: string; permissionStructure: string }, verb: string) {
    if (department.permissionStructure === "company") throw new ConflictException(`Không thể ${verb} "${department.name}" vì đây là cấp Công ty.`);
    const people = await tx.employee.count({ where: { departmentId: department.id } });
    if (people) throw new ConflictException(`Không thể ${verb} "${department.name}" vì còn ${people} nhân sự. Hãy chuyển nhân sự sang phòng ban khác trước.`);
  }

  // 1Office moves the departments below up one level, and restoring does not bring them back.
  private async liftChildren(tx: Tx, department: { id: string; parentId: string | null }, log: Log, status?: "active") {
    const children = await tx.department.findMany({ where: { parentId: department.id, status }, include, orderBy: DEPARTMENT_ORDER });
    const clash = children.length ? await tx.department.findFirst({
      where: { parentId: department.parentId, id: { not: department.id }, name: { in: children.map(({ name }) => name) } }, select: { name: true }
    }) : null;
    // Top-level names may repeat.
    if (clash && department.parentId) throw new ConflictException(`Phòng ban con "${clash.name}" trùng tên với một phòng ban ở cấp trên. Hãy đổi tên trước.`);
    for (const child of children) {
      const after = await tx.department.update({ where: { id: child.id }, data: { parentId: department.parentId }, include });
      await log("update", child, after, child.id);
    }
  }

  private async change<T>(user: AuthenticatedUser, id: string, run: (tx: Tx, before: Prisma.DepartmentGetPayload<{ include: typeof include }>, log: Log) => Promise<T>) {
    const account = user.account;
    if (!account) throw new BadRequestException("Không xác định được tài khoản thực hiện.");
    const who = { ...this.audit.contextFields(), actorId: account.employeeId ?? null, actorAccountId: account.id };
    try {
      return await this.prisma.$transaction(async (tx) => {
        // Shared with the Excel import: one change of the tree at a time.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(9092026)::text`;
        const before = await tx.department.findUnique({ where: { id }, include });
        if (!before) throw new NotFoundException("Phòng ban không còn tồn tại.");
        return run(tx, before, async (action, from, to, entityId = id) => {
          await tx.auditLog.create({
            data: { ...who, action: `department.${action}`, entityType: "Department", entityId, ...(from ? { beforeValue: json(from) } : {}), ...(to ? { afterValue: json(to) } : {}) }
          });
        });
      }, { timeout: 30_000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === "P2002") {
          throw new ConflictException(violatesUnique(error, "code") ? "Mã đã tồn tại" : "Tên phòng ban đã tồn tại trong cùng phòng ban cha.");
        }
        if (error.code === "P2003" || error.code === "P2014") throw new ConflictException("Phòng ban còn dữ liệu liên kết nên không thể xóa. Bạn có thể đóng phòng ban.");
      }
      throw error;
    }
  }
}

type Log = (action: string, before: object | null, after: object | null, entityId?: string) => Promise<void>;
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
