import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type LeaveType } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { leaveSymbol, leaveTypeKey, previousLeaveTypeKey, sharesLeaveTypeKey, type LeaveSign } from "./leave-symbol";
import { employmentReasonHistoryWhere, REASON_HISTORY_ACTIONS, type ReasonHistoryQuery } from "../employees/employment-reason-history";
import { appliesToAbsence } from "../attendance-requests/absence-reasons";
import { cleanTemplateNote } from "../attendance/attendance-template-note";
import { ANNUAL_LEAVE_CODE } from "./leave-balances.service";
import { leavePerson } from "./leave-type-rules";
import type { CreateLeaveTypeDto, UpdateLeaveTypeDto } from "./leave.dto";

const HISTORY_PAGE = 50;
const HISTORY_LABELS: Record<string, string> = {
  name: "Lý do xin nghỉ", symbol: "Ký hiệu", minDaysBefore: "Được tạo trước", paid: "Tính công", status: "Trạng thái",
  maxDaysWeek: "Tối đa/Tuần", maxDaysMonth: "Tối đa/Tháng", maxDaysQuarter: "Tối đa/Quý", maxDaysYear: "Tối đa/Năm",
  departmentIds: "Phòng ban áp dụng", positionIds: "Vị trí áp dụng", accountIds: "Người áp dụng",
  sortOrder: "Thứ tự", requiresDocument: "Đính kèm file", requireAnnualUsed: "Dùng hết phép năm trước",
  annualUsedThreshold: "Bỏ qua khi phép dư dưới (ngày)", description: "Mô tả",
  maxDaysPerRequest: "Tối đa/Đơn", deductsBalance: "Trừ quỹ phép", minUnit: "Nghỉ tối thiểu", gender: "Áp dụng cho", allowDuringProbation: "Khi thử việc"
};
// Fields copied from the form as they are.
const PLAIN_FIELDS = [
  "paid", "deductsBalance", "minUnit", "maxDaysPerRequest", "requiresDocument", "gender", "allowDuringProbation", "sortOrder",
  "minDaysBefore", "maxDaysWeek", "maxDaysMonth", "maxDaysQuarter", "maxDaysYear", "departmentIds", "positionIds", "accountIds",
  "requireAnnualUsed", "annualUsedThreshold"
] as const;
// Types the migration creates from the Labour Code. The company may turn them off but not delete them.
export const SYSTEM_LEAVE_CODES = new Set([ANNUAL_LEAVE_CODE, "sick", "unpaid", "marriage", "child_marriage", "bereavement", "maternity"]);
// Who a type is for is HR's business, so lists that everyone can read leave it out.
const HR_FIELDS = { departmentIds: true, positionIds: true, accountIds: true, description: true, createdById: true, updatedById: true } as const;
type Targets = Pick<LeaveType, "departmentIds" | "positionIds" | "accountIds">;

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
      omit: HR_FIELDS,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }]
    });
  }

  // The reasons one person may choose on the leave form (LV-37).
  async optionsFor(employeeId: string) {
    const [person, types] = await Promise.all([
      leavePerson(this.prisma, employeeId),
      this.prisma.leaveType.findMany({ where: { status: "active" }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] })
    ]);
    if (!person) return [];
    return types
      .filter((type) => appliesToAbsence(person, type))
      .map((type) => Object.fromEntries(Object.entries(type).filter(([key]) => !(key in HR_FIELDS))));
  }

  // Everything the settings page shows and edits.
  async catalog() {
    const active = { where: { status: "active" as const }, select: { id: true, name: true }, orderBy: { name: "asc" as const } };
    const [items, departments, positions, accounts] = await Promise.all([
      this.prisma.leaveType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
      this.prisma.department.findMany(active),
      this.prisma.jobPosition.findMany(active),
      this.prisma.userAccount.findMany({ select: { id: true, displayName: true, accountStatus: true }, orderBy: { displayName: "asc" } })
    ]);
    const names = new Map(accounts.map((account) => [account.id, account.displayName]));
    const nameOf = (id: string | null) => (id ? (names.get(id) ?? null) : null);
    return {
      items: items.map(({ createdById, updatedById, ...type }) => ({
        ...type,
        description: cleanTemplateNote(type.description),
        creatorName: nameOf(createdById),
        updaterName: nameOf(updatedById),
        system: SYSTEM_LEAVE_CODES.has(type.code)
      })),
      catalogs: {
        departments,
        positions,
        accounts: accounts.filter((account) => account.accountStatus === "active").map((account) => ({ id: account.id, name: account.displayName }))
      }
    };
  }

  async create(dto: CreateLeaveTypeDto, actorId?: string, accountId?: string) {
    const code = dto.code?.trim() ?? (await this.newCode(dto.symbol));
    await this.assertSignFree({ code, symbol: dto.symbol });
    await this.assertRules(code, dto);
    const created = await this.prisma.leaveType
      .create({ data: { ...this.data(dto), code, name: dto.name.trim(), symbol: dto.symbol, createdById: accountId } })
      .catch((error: unknown) => {
        throw this.duplicate(error);
      });
    await this.writeAudit("leave_type.create", created.id, null, created, actorId, accountId);
    return created;
  }

  async update(id: string, dto: UpdateLeaveTypeDto, actorId?: string, accountId?: string) {
    const before = await this.find(id);
    if (dto.symbol !== undefined && dto.symbol !== before.symbol) await this.assertSignCanChange(before, dto.symbol);
    await this.assertRules(before.code, dto, before);
    const updated = await this.prisma.leaveType
      .update({
        where: { id },
        data: {
          ...this.data(dto),
          ...(dto.symbol !== undefined ? { symbol: dto.symbol } : {}),
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
          updatedById: accountId
        }
      })
      .catch((error: unknown) => {
        throw this.duplicate(error);
      });
    await this.writeAudit("leave_type.update", id, before, updated, actorId, accountId);
    return updated;
  }

  // A type that requests or balances use can only be archived, so history keeps its name.
  async remove(id: string, actorId?: string, accountId?: string) {
    const leaveType = await this.find(id);
    if (SYSTEM_LEAVE_CODES.has(leaveType.code)) throw new ConflictException("Đây là lý do nghỉ có sẵn của hệ thống nên không xoá được. Hãy chuyển sang Không hoạt động.");
    const [balances, requests] = await Promise.all([
      this.prisma.leaveBalance.count({ where: { leaveTypeId: id } }),
      this.prisma.request.count({ where: { type: "leave", subType: leaveType.code } })
    ]);
    if (balances + requests > 0) throw new ConflictException("Loại nghỉ đã được dùng nên không xoá được. Hãy ngừng sử dụng loại nghỉ này.");
    await this.prisma.leaveType.delete({ where: { id } });
    await this.writeAudit("leave_type.delete", id, leaveType, null, actorId, accountId);
    return { id, deleted: true };
  }

  private data(dto: UpdateLeaveTypeDto) {
    return {
      ...Object.fromEntries(PLAIN_FIELDS.filter((field) => dto[field] !== undefined).map((field) => [field, dto[field]])),
      ...(dto.description !== undefined ? { description: cleanTemplateNote(dto.description) } : {})
    };
  }

  private async assertRules(code: string, dto: UpdateLeaveTypeDto, before?: Targets) {
    if (code === ANNUAL_LEAVE_CODE && dto.requireAnnualUsed) throw new BadRequestException("Nghỉ phép năm không thể yêu cầu dùng hết phép năm trước.");
    // Keep what was already chosen, even if it has closed since. Only new choices must be active.
    const added = (field: keyof Targets) => (dto[field] ?? []).filter((id) => !before?.[field].includes(id));
    const [departments, positions, accounts] = [added("departmentIds"), added("positionIds"), added("accountIds")];
    const found = await Promise.all([
      departments.length ? this.prisma.department.count({ where: { id: { in: departments }, status: "active" } }) : 0,
      positions.length ? this.prisma.jobPosition.count({ where: { id: { in: positions }, status: "active" } }) : 0,
      accounts.length ? this.prisma.userAccount.count({ where: { id: { in: accounts }, accountStatus: "active" } }) : 0
    ]);
    if (found[0] !== departments.length || found[1] !== positions.length || found[2] !== accounts.length) {
      throw new BadRequestException("Đối tượng áp dụng không còn hoạt động.");
    }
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
    // Records written before a field existed do not have it; an empty value then means nothing changed.
    const shown = (value: unknown) => (value === undefined || value === "" || value === false || (Array.isArray(value) && !value.length) ? "null" : JSON.stringify(value));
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
          changedFields: action === "update" ? Object.keys(HISTORY_LABELS).filter((key) => key in after && shown(before[key]) !== shown(after[key])).map((key) => HISTORY_LABELS[key]) : []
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

  private async writeAudit(action: string, entityId: string, before: unknown, after: unknown, actorId?: string, actorAccountId?: string) {
    const json = (value: unknown) => (value === null ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId, actorAccountId, action, entityType: "LeaveType", entityId, beforeValue: json(before), afterValue: json(after) }
    });
  }
}
