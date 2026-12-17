import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { leaveSymbol, leaveTypeKey, previousLeaveTypeKey, sharesLeaveTypeKey, type LeaveSign } from "./leave-symbol";
import { employmentReasonHistoryWhere, REASON_HISTORY_ACTIONS, type ReasonHistoryQuery } from "../employees/employment-reason-history";
import type { CreateLeaveTypeDto, UpdateLeaveTypeDto } from "./leave.dto";

const HISTORY_PAGE = 50;
const HISTORY_LABELS: Record<string, string> = {
  name: "Lý do xin nghỉ", symbol: "Ký hiệu", paid: "Tính công", status: "Trạng thái", maxDaysPerRequest: "Tối đa/Đơn",
  sortOrder: "Thứ tự", requiresDocument: "Đính kèm file", deductsBalance: "Trừ quỹ phép", minUnit: "Nghỉ tối thiểu",
  gender: "Áp dụng cho", allowDuringProbation: "Khi thử việc"
};

// LV-09. Types seeded from the Labour Code by migration 20261126010000_approval_engine; HR edits them.
@Injectable()
export class LeaveTypesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService
  ) {}

  findAll(includeArchived = false) {
    return this.prisma.leaveType.findMany({
      where: includeArchived ? undefined : { status: "active" },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
    });
  }

  async create(dto: CreateLeaveTypeDto, actorId?: string) {
    const code = dto.code?.trim() ?? (await this.newCode(dto.symbol));
    await this.assertSignFree({ code, symbol: dto.symbol });
    const created = await this.prisma.leaveType
      .create({ data: { ...this.data(dto), code, name: dto.name.trim(), symbol: dto.symbol } })
      .catch((error: unknown) => {
        throw this.duplicate(error);
      });
    await this.writeAudit("leave_type.create", created.id, null, created, actorId);
    return created;
  }

  async update(id: string, dto: UpdateLeaveTypeDto, actorId?: string) {
    const before = await this.find(id);
    if (dto.symbol !== undefined && dto.symbol !== before.symbol) await this.assertSignCanChange(before, dto.symbol);
    const updated = await this.prisma.leaveType
      .update({
        where: { id },
        data: {
          ...this.data(dto),
          ...(dto.symbol !== undefined ? { symbol: dto.symbol } : {}),
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {})
        }
      })
      .catch((error: unknown) => {
        throw this.duplicate(error);
      });
    await this.writeAudit("leave_type.update", id, before, updated, actorId);
    return updated;
  }

  // A type that requests or balances use can only be archived, so history keeps its name.
  async remove(id: string, actorId?: string) {
    const leaveType = await this.find(id);
    const [balances, requests] = await Promise.all([
      this.prisma.leaveBalance.count({ where: { leaveTypeId: id } }),
      this.prisma.request.count({ where: { type: "leave", subType: leaveType.code } })
    ]);
    if (balances + requests > 0) throw new ConflictException("Loại nghỉ đã được dùng nên không xoá được. Hãy ngừng sử dụng loại nghỉ này.");
    await this.prisma.leaveType.delete({ where: { id } });
    await this.writeAudit("leave_type.delete", id, leaveType, null, actorId);
    return { id, deleted: true };
  }

  private data(dto: UpdateLeaveTypeDto) {
    return {
      ...(dto.paid !== undefined ? { paid: dto.paid } : {}),
      ...(dto.deductsBalance !== undefined ? { deductsBalance: dto.deductsBalance } : {}),
      ...(dto.minUnit !== undefined ? { minUnit: dto.minUnit } : {}),
      ...(dto.maxDaysPerRequest !== undefined ? { maxDaysPerRequest: dto.maxDaysPerRequest } : {}),
      ...(dto.requiresDocument !== undefined ? { requiresDocument: dto.requiresDocument } : {}),
      ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
      ...(dto.allowDuringProbation !== undefined ? { allowDuringProbation: dto.allowDuringProbation } : {}),
      ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {})
    };
  }

  async history(id: string, query: ReasonHistoryQuery) {
    const { createdAt } = employmentReasonHistoryWhere(id, query);
    const page = query.page ?? 1;
    const rows = await this.prisma.auditLog.findMany({
      where: { entityId: id, entityType: "LeaveType", createdAt, action: { in: (query.action ? [query.action] : REASON_HISTORY_ACTIONS).map((action) => "leave_type." + action) } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * HISTORY_PAGE,
      take: HISTORY_PAGE + 1,
      select: { id: true, action: true, createdAt: true, beforeValue: true, afterValue: true, employee: { select: { fullName: true } }, actorAccount: { select: { displayName: true } } }
    });
    const fields = (value: Prisma.JsonValue) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
    return {
      entries: rows.slice(0, HISTORY_PAGE).map((row) => {
        const before = fields(row.beforeValue), after = fields(row.afterValue);
        const action = row.action.slice("leave_type.".length);
        return {
          id: row.id,
          action,
          actor: row.employee?.fullName ?? row.actorAccount?.displayName ?? null,
          createdAt: row.createdAt,
          changedFields: action === "update" ? Object.keys(HISTORY_LABELS).filter((key) => (before[key] ?? null) !== (after[key] ?? null)).map((key) => HISTORY_LABELS[key]) : []
        };
      }),
      nextPage: rows.length > HISTORY_PAGE ? page + 1 : null
    };
  }

  // HR names a type by its sign. The code only has to be stable and free.
  private async newCode(symbol: string) {
    const base = "leave_" + leaveTypeKey({ code: "", symbol }).slice("LEAVE_TYPE_".length).toLowerCase();
    const taken = new Set((await this.prisma.leaveType.findMany({ select: { code: true } })).map((type) => type.code));
    let code = base;
    for (let next = 2; taken.has(code); next++) code = `${base}_${next}`;
    return code;
  }

  // Two signs that differ only by case or accents give the same formula column, so compare the column names.
  private async assertSignFree(type: LeaveSign, id?: string) {
    const others = await this.prisma.leaveType.findMany({ where: id ? { id: { not: id } } : undefined, select: { code: true, symbol: true, name: true } });
    const taken = others.find((other) => sharesLeaveTypeKey(type, other));
    if (taken) throw new ConflictException(`Ký hiệu trùng với loại nghỉ "${taken.name}" (${leaveSymbol(taken)}).`);
  }

  private async assertSignCanChange(before: LeaveSign & { id: string }, symbol: string) {
    const after = { code: before.code, symbol };
    await this.assertSignFree(after, before.id);
    const key = leaveTypeKey(before);
    if (key === leaveTypeKey(after) || key === previousLeaveTypeKey(before)) return;
    const used = new RegExp(`\\b${key}\\b`, "i");
    const templates = await this.prisma.attendanceTemplate.findMany({ select: { name: true, formulaRows: true } });
    const names = templates.filter((template) => used.test(JSON.stringify(template.formulaRows ?? null))).map((template) => template.name);
    if (names.length)
      throw new ConflictException(`Công thức của mẫu bảng công ${names.slice(0, 3).join(", ")} đang dùng ${key}. Đổi sang ${previousLeaveTypeKey(before)} trong công thức rồi sửa ký hiệu.`);
  }

  private async find(id: string) {
    const leaveType = await this.prisma.leaveType.findUnique({ where: { id } });
    if (!leaveType) throw new NotFoundException("Không tìm thấy loại nghỉ.");
    return leaveType;
  }

  private duplicate(error: unknown) {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" ? new ConflictException("Ký hiệu loại nghỉ đã tồn tại.") : error;
  }

  private async writeAudit(action: string, entityId: string, before: unknown, after: unknown, actorId?: string) {
    const json = (value: unknown) => (value === null ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId, action, entityType: "LeaveType", entityId, beforeValue: json(before), afterValue: json(after) }
    });
  }
}
