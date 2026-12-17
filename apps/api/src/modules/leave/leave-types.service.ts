import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { leaveSymbol, leaveTypeKey, previousLeaveTypeKey, sharesLeaveTypeKey, type LeaveSign } from "./leave-symbol";
import type { CreateLeaveTypeDto, UpdateLeaveTypeDto } from "./leave.dto";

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
    await this.assertSignFree({ code: dto.code.trim(), symbol: dto.symbol });
    const created = await this.prisma.leaveType
      .create({ data: { ...this.data(dto), code: dto.code.trim(), name: dto.name.trim(), symbol: dto.symbol } })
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

  // Two signs that differ only by case or accents give the same formula column, so compare the column names.
  private async assertSignFree(type: LeaveSign, id?: string) {
    const others = await this.prisma.leaveType.findMany({ where: id ? { id: { not: id } } : undefined, select: { code: true, symbol: true, name: true } });
    const taken = others.find((other) => sharesLeaveTypeKey(type, other));
    if (taken) throw new ConflictException(`Mã hoặc ký hiệu trùng với loại nghỉ "${taken.name}" (${leaveSymbol(taken)}).`);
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
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" ? new ConflictException("Mã hoặc ký hiệu loại nghỉ đã tồn tại.") : error;
  }

  private async writeAudit(action: string, entityId: string, before: unknown, after: unknown, actorId?: string) {
    const json = (value: unknown) => (value === null ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId, action, entityType: "LeaveType", entityId, beforeValue: json(before), afterValue: json(after) }
    });
  }
}
