import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import type { ApprovalDelegation, Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { APPROVAL_ADMIN_PERMISSION } from "../approvals/engine/approval-org.service";
import { ApprovalDelegationService } from "../approvals/engine/approval-delegations.service";
import { ApprovalEngineService, type Notice } from "../approvals/engine/approval-engine.service";
import { companyDay } from "../approvals/engine/company-day";
import { REQUEST_TYPE_LABEL, isRequestType } from "../approvals/engine/request-types";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { CreateDelegationDto, DelegationQueryDto, UpdateDelegationDto } from "./delegations.dto";

type Tx = Prisma.TransactionClient;

const dbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
const iso = (value: Date) => value.toISOString().slice(0, 10);
// Same as the engine: someone on their way out may still approve until they leave.
const WORKING = ["active", "onboarding", "offboarding"];

// Two periods and two type lists overlap (an empty list means every type).
export function delegationsOverlap(
  a: { fromDate: string; toDate: string; requestTypes: string[] },
  b: { fromDate: string; toDate: string; requestTypes: string[] }
) {
  if (a.fromDate > b.toDate || b.fromDate > a.toDate) return false;
  if (a.requestTypes.length === 0 || b.requestTypes.length === 0) return true;
  return a.requestTypes.some((type) => b.requestTypes.includes(type));
}

// Where a delegation stands today: not started, in effect, or over (dates passed, ended, cancelled).
export function delegationState(row: Pick<ApprovalDelegation, "status" | "fromDate" | "toDate">, today: string) {
  if (row.status !== "active") return row.status as "ended" | "cancelled";
  if (iso(row.fromDate) > today) return "upcoming";
  if (iso(row.toDate) < today) return "expired";
  return "in_effect";
}

// AU-21: people hand their approvals to someone else while away (docs/design/approval-engine.md
// §5.8). Their own delegations need only a signed-in profile; delegations of others, or the list of
// everyone's, need permission.approvals.manage. In effect, the delegate joins the steps the
// delegator has to decide (ApprovalDelegationService) and approves in their place (AP-22).
@Injectable()
export class DelegationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly dataScope: DataScopeService,
    private readonly engine: ApprovalEngineService,
    private readonly delegations: ApprovalDelegationService
  ) {}

  async list(user: AuthenticatedUser, query: DelegationQueryDto) {
    const me = user.account?.employeeId ?? null;
    const all = query.scope === "all";
    if (all) await this.requireManage(user);
    else if (!me) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự.");

    const rows = await this.prisma.approvalDelegation.findMany({
      where: { ...(all ? {} : { OR: [{ delegatorId: me! }, { delegateId: me! }] }), ...(query.status ? { status: query.status } : {}) },
      orderBy: [{ fromDate: "desc" }, { createdAt: "desc" }],
      take: 500
    });
    const people = await this.people(rows.flatMap((row) => [row.delegatorId, row.delegateId]));
    const today = iso(companyDay());
    return {
      canManage: await this.canManage(user),
      items: rows.map((row) => this.view(row, people, today))
    };
  }

  // The picker of the form: working employees matching a name or code. Only what the intranet shows
  // anyway (name, code, title, department).
  async candidates(q?: string) {
    const text = q?.trim();
    return this.prisma.employee.findMany({
      where: {
        status: { in: WORKING as never },
        userAccount: { accountStatus: "active" },
        ...(text ? { OR: [{ fullName: { contains: text, mode: "insensitive" } }, { code: { contains: text, mode: "insensitive" } }] } : {})
      },
      select: { id: true, code: true, fullName: true, title: true, department: { select: { id: true, name: true } } },
      orderBy: { fullName: "asc" },
      take: 20
    });
  }

  async create(user: AuthenticatedUser, dto: CreateDelegationDto) {
    const me = user.account?.employeeId ?? null;
    const delegatorId = dto.delegatorId ?? me;
    if (!delegatorId) throw new BadRequestException("Tài khoản chưa gắn hồ sơ nhân sự: hãy chọn người uỷ quyền.");
    if (delegatorId !== me) await this.requireManage(user);
    const input = { delegatorId, delegateId: dto.delegateId, fromDate: dto.fromDate, toDate: dto.toDate, requestTypes: [...new Set(dto.requestTypes ?? [])] };

    let notices: Notice[] = [];
    const created = await this.prisma.$transaction(async (tx) => {
      await this.validate(tx, input);
      const row = await tx.approvalDelegation.create({
        data: { ...input, fromDate: dbDate(input.fromDate), toDate: dbDate(input.toDate), note: dto.note?.trim() || null, createdById: me }
      });
      await this.writeAudit(tx, user, "delegation.create", row, null);
      if (delegationState(row, iso(companyDay())) === "in_effect") notices = await this.delegations.apply(tx, row);
      return row;
    });

    await this.engine.dispatch([this.delegatedNotice(created), ...notices], { employeeId: me ?? "", accountId: user.account?.id });
    return this.one(created.id);
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateDelegationDto) {
    const me = user.account?.employeeId ?? null;
    let notices: Notice[] = [];
    await this.prisma.$transaction(async (tx) => {
      const current = await this.owned(tx, user, id);
      if (current.status !== "active") throw new ConflictException("Uỷ quyền đã kết thúc hoặc đã huỷ, không sửa được.");

      if (dto.status === "ended") {
        const ended = await tx.approvalDelegation.update({ where: { id }, data: { status: "ended", endedAt: new Date(), endedById: me } });
        await this.delegations.pull(tx, current);
        await this.writeAudit(tx, user, "delegation.end", ended, current);
        return;
      }

      const input = {
        delegatorId: current.delegatorId,
        delegateId: dto.delegateId ?? current.delegateId,
        fromDate: dto.fromDate ?? iso(current.fromDate),
        toDate: dto.toDate ?? iso(current.toDate),
        requestTypes: dto.requestTypes ? [...new Set(dto.requestTypes)] : current.requestTypes
      };
      await this.validate(tx, input, id);
      const updated = await tx.approvalDelegation.update({
        where: { id },
        data: {
          delegateId: input.delegateId,
          fromDate: dbDate(input.fromDate),
          toDate: dbDate(input.toDate),
          requestTypes: input.requestTypes,
          ...(dto.note !== undefined ? { note: dto.note.trim() || null } : {})
        }
      });
      // Simplest correct order: take the old delegate off, then apply the new terms.
      await this.delegations.pull(tx, current);
      if (delegationState(updated, iso(companyDay())) === "in_effect") notices = await this.delegations.apply(tx, updated);
      await this.writeAudit(tx, user, "delegation.update", updated, current);
    });
    await this.engine.dispatch(notices, { employeeId: me ?? "", accountId: user.account?.id });
    return this.one(id);
  }

  // DELETE: cancels (kept for the record); the delegate leaves the open steps.
  async cancel(user: AuthenticatedUser, id: string) {
    await this.prisma.$transaction(async (tx) => {
      const current = await this.owned(tx, user, id);
      if (current.status === "cancelled") return;
      const cancelled = await tx.approvalDelegation.update({ where: { id }, data: { status: "cancelled", endedAt: new Date(), endedById: user.account?.employeeId ?? null } });
      await this.delegations.pull(tx, current);
      await this.writeAudit(tx, user, "delegation.cancel", cancelled, current);
    });
    return this.one(id);
  }

  private async validate(tx: Tx, input: { delegatorId: string; delegateId: string; fromDate: string; toDate: string; requestTypes: string[] }, exceptId?: string) {
    if (input.delegatorId === input.delegateId) throw new BadRequestException("Không uỷ quyền cho chính mình.");
    if (input.fromDate > input.toDate) throw new BadRequestException("Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.");
    if (input.toDate < iso(companyDay())) throw new BadRequestException("Ngày kết thúc uỷ quyền đã qua.");

    const people = await tx.employee.findMany({ where: { id: { in: [input.delegatorId, input.delegateId] } }, select: { id: true, status: true, fullName: true } });
    if (!people.some((person) => person.id === input.delegatorId)) throw new BadRequestException("Không tìm thấy người uỷ quyền.");
    const delegate = people.find((person) => person.id === input.delegateId);
    if (!delegate) throw new BadRequestException("Không tìm thấy người nhận uỷ quyền.");
    if (!WORKING.includes(delegate.status)) throw new BadRequestException(`${delegate.fullName} không còn làm việc, không nhận uỷ quyền được.`);

    const others = await tx.approvalDelegation.findMany({
      where: { delegatorId: input.delegatorId, status: "active", fromDate: { lte: dbDate(input.toDate) }, toDate: { gte: dbDate(input.fromDate) }, ...(exceptId ? { id: { not: exceptId } } : {}) }
    });
    const clash = others.find((other) => delegationsOverlap(input, { fromDate: iso(other.fromDate), toDate: iso(other.toDate), requestTypes: other.requestTypes }));
    if (clash) throw new BadRequestException(`Đã có uỷ quyền từ ${formatDate(iso(clash.fromDate))} đến ${formatDate(iso(clash.toDate))} trùng thời gian và loại đơn.`);
  }

  // The delegator edits their own; approval admins edit anyone's.
  private async owned(tx: Tx, user: AuthenticatedUser, id: string) {
    const row = await tx.approvalDelegation.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Không tìm thấy uỷ quyền.");
    if (row.delegatorId !== user.account?.employeeId) await this.requireManage(user);
    return row;
  }

  private async canManage(user: AuthenticatedUser) {
    const account = user.account;
    if (!account) return false;
    if (account.adminRole === "system_admin") return true;
    return (await this.dataScope.grantsFor(account.id, [APPROVAL_ADMIN_PERMISSION])).length > 0;
  }

  private async requireManage(user: AuthenticatedUser) {
    if (!(await this.canManage(user))) throw new ForbiddenException("Cần quyền quản trị quy trình duyệt để quản lý uỷ quyền của người khác.");
  }

  private async one(id: string) {
    const row = await this.prisma.approvalDelegation.findUniqueOrThrow({ where: { id } });
    return this.view(row, await this.people([row.delegatorId, row.delegateId]), iso(companyDay()));
  }

  private async people(ids: string[]) {
    const rows = await this.prisma.employee.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, code: true, fullName: true, avatarUrl: true, department: { select: { id: true, name: true } } }
    });
    return new Map(rows.map((row) => [row.id, row]));
  }

  private view(row: ApprovalDelegation, people: Awaited<ReturnType<DelegationsService["people"]>>, today: string) {
    return {
      id: row.id,
      delegator: people.get(row.delegatorId) ?? { id: row.delegatorId, fullName: row.delegatorId },
      delegate: people.get(row.delegateId) ?? { id: row.delegateId, fullName: row.delegateId },
      fromDate: iso(row.fromDate),
      toDate: iso(row.toDate),
      requestTypes: row.requestTypes,
      requestTypeLabels: row.requestTypes.map((type) => (isRequestType(type) ? REQUEST_TYPE_LABEL[type] : type)),
      note: row.note,
      status: row.status,
      state: delegationState(row, today),
      endedAt: row.endedAt,
      createdAt: row.createdAt
    };
  }

  private delegatedNotice(row: ApprovalDelegation): Notice {
    return {
      event: "approval.delegated",
      employeeIds: [row.delegateId],
      title: `Bạn được uỷ quyền duyệt đơn từ ${formatDate(iso(row.fromDate))} đến ${formatDate(iso(row.toDate))}`,
      body: row.note ?? undefined,
      link: "/user/requests/delegations",
      requestId: row.id
    };
  }

  private async writeAudit(tx: Tx, user: AuthenticatedUser, action: string, after: ApprovalDelegation, before: ApprovalDelegation | null) {
    await tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId ?? null,
        action,
        entityType: "ApprovalDelegation",
        entityId: after.id,
        beforeValue: before ? (JSON.parse(JSON.stringify(before)) as Prisma.InputJsonValue) : undefined,
        afterValue: JSON.parse(JSON.stringify(after)) as Prisma.InputJsonValue
      }
    });
  }
}

function formatDate(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}
