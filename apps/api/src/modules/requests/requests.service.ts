import { changeRecordComment, commentRights, replyRoot, visibleComment } from "../../common/discussion/comment-thread";
import { readCommentSettings } from "../../common/discussion/comment-settings";
import type { EditRecordCommentDto } from "../../common/discussion/thread.dto";
import { BadRequestException, ConflictException, ForbiddenException, HttpException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma, type Request } from "@prisma/client";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { COMMENT_FILE, commentAttachments, prepareComment } from "../../common/discussion/comment-content";
import { requestCreationScope, REQUEST_MANAGE_PERMISSIONS } from "./request-creation-scope";
import { RequestAttachmentPolicy } from "./request-attachment.policy";
import { prepareRequestFormExtras } from "./request-form-fields";
import { overtimeReviewUsage } from "../attendance-requests/overtime-limits";
import { readCatalog } from "../attendance-requests/request-catalogs";
import { assertAttendanceSubmission, assertRequestDescription, assertRequestTiming, assertRequestTypeEnabled, isRuledRequest, readRequestRules } from "../attendance-requests/request-rules";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { paginated, pageArgs, sortArgs } from "../../common/pagination/list-query";
import { PrismaService } from "../../common/prisma/prisma.service";
import { directoryParticipants } from "../directory/directory.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ApprovalEngineService, canMakeFinalDecision, type EngineActor, type Notice } from "../approvals/engine/approval-engine.service";
import { awaitingFirstReview, isCalendarRequest } from "../approvals/engine/attendance-revision";
import { defaultFlow, parseFlow } from "../approvals/engine/flow";
import { shiftConsentEmployee, shiftConsentNode, withShiftConsent } from "../approvals/engine/shift-consent";
import { REQUEST_CODE_PREFIX, REQUEST_TYPE_LABEL, RequestTypeRegistry, isRequestType, isRequestWorkflowType, type RequestType } from "../approvals/engine/request-types";
import type { BulkApprovalDto, FinalRequestDecisionDto, ForwardApprovalDto, RequestFollowersDto, CreateOnBehalfDto, CreateRequestDto, RequestBox, RequestListQueryDto, UpdateRequestDto } from "./requests.dto";

type Tx = Prisma.TransactionClient;

export const REQUEST_VIEW_PERMISSIONS = ["permission.requests.view", "permission.requests.manage"] as const;

const PERSON = { select: { id: true, code: true, fullName: true, avatarUrl: true, department: { select: { id: true, name: true } },
  position: { select: { id: true, name: true } }, jobTitle: { select: { id: true, name: true } } } } as const;

const LIST_INCLUDE = {
  requester: PERSON,
  steps: {
    where: { status: "active" as const },
    select: { id: true, name: true, dueAt: true, round: true, status: true, assignees: { select: { employeeId: true, status: true, employee: { select: { id: true, fullName: true, avatarUrl: true } } } } }
  }
} satisfies Prisma.RequestInclude;

const DETAIL_INCLUDE = {
  requester: PERSON,
  workflowVersion: { select: { id: true, version: true, settings: true, flowDefinition: true, workflow: { select: { id: true, name: true } } } },
  steps: {
    orderBy: { openedAt: "asc" as const },
    include: { assignees: { include: { employee: { select: { id: true, fullName: true, avatarUrl: true } } } } }
  },
  followers: true
} satisfies Prisma.RequestInclude;

function dateOnly(value: Date | null) {
  return value ? value.toISOString().slice(0, 10) : null;
}

function companyYear(now = new Date()) {
  return new Intl.DateTimeFormat("en", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }).format(now);
}

const declinedStatuses = { in: ["rejected", "cancelled", "returned"] } satisfies Prisma.EnumRequestStatusFilter;
const scopeRestrictedBoxes: RequestBox[] = ["all", "department"];
const noRequests = { id: { in: [] } } satisfies Prisma.RequestWhereInput;
const vietnamOffset = 7 * 60 * 60 * 1000;
const ON_BEHALF_TYPES: ReadonlySet<RequestType> = new Set([
  "leave", "absence", "overtime", "checkin_out", "shift_extension", "shift_registration", "business_trip", "work_regime", "resignation"
]);

function listReason(request: Request) {
  const payload = request.payload as Record<string, unknown> | null;
  const fields: Partial<Record<RequestType, string[]>> = {
    leave: ["leaveTypeName", "reason"], absence: ["kindLabel", "reason"], overtime: ["reason", "kindLabel"],
    checkin_out: ["reason"], shift_change: ["reason"], resignation: ["reason"], business_trip: ["tripReason", "purpose"]
  };
  const value = fields[request.type as RequestType]?.map((key) => payload?.[key]).find((item) => typeof item === "string" && item.trim());
  return typeof value === "string" ? value.trim().slice(0, 300) : null;
}

function listDates(request: Request) {
  const payload = request.payload as Record<string, unknown> | null;
  const days = request.type === "leave" || request.type === "business_trip" ? payload?.days
    : request.type === "absence" ? payload?.ranges : null;
  if (!Array.isArray(days)) return [];
  const dates = days.flatMap((day) => typeof day?.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day.date) ? [day.date] : []);
  return [...new Set<string>(dates)].sort();
}

// Requests of every type (LV-02 → LV-07) and the approver's inbox / timeline (AP-14, AP-19).
// Type-specific rules live in the handlers; the approval flow lives in ApprovalEngineService.
// AT-40 "Chốt đơn": no request is created or edited for days of a month whose requests are locked.
async function assertRequestsOpen(tx: Tx, dates: string[],requesterId:string) {
  const months = [...new Set(dates.map((date) => date.slice(0, 7)))];
  if (months.length === 0) return;
  const locked = await tx.attendancePeriod.findMany({ where: { month: { in: months }, requestsLockedAt: { not: null } }, select: { month: true }, orderBy: { month: "asc" } });
  if (locked.length > 0) {
    throw new BadRequestException(`Đơn từ tháng ${locked.map(({ month }) => `${Number(month.slice(5))}/${month.slice(0, 4)}`).join(", ")} đã chốt, không tạo hoặc sửa đơn cho những ngày này được.`);
  }
  const template=await tx.attendanceTemplatePeriod.findFirst({where:{employeeIds:{has:requesterId},requestsLockedAt:{not:null},OR:[...new Set(dates)].map(date=>({from:{lte:new Date(date)},to:{gte:new Date(date)}}))},select:{template:{select:{name:true}}}});
  if(template)throw new BadRequestException(`Đơn từ thuộc kỳ của ${template.template.name} đã chốt, không tạo hoặc sửa đơn cho những ngày này được.`);
}

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly dataScope: DataScopeService,
    private readonly engine: ApprovalEngineService,
    private readonly registry: RequestTypeRegistry,
    private readonly attachments: RequestAttachmentPolicy,
    private readonly storage: ObjectStorageService
  ) {}

  // Request types that can be created now, with their condition fields for the workflow designer.
  types() {
    return this.registry.types().map((type) => ({
      type,
      label: isRequestType(type) ? REQUEST_TYPE_LABEL[type] : type,
      conditionFields: this.registry.require(type).conditionFields()
    }));
  }

  async create(user: AuthenticatedUser, dto: CreateRequestDto, options: { internal?: boolean } = {}) {
    const actor = this.actor(user);
    const handler = this.registry.get(dto.type);
    if (!handler) throw new BadRequestException(`${REQUEST_TYPE_LABEL[dto.type]} chưa được hỗ trợ.`);
    if (handler.internalOnly && !options.internal) throw new ForbiddenException(`${REQUEST_TYPE_LABEL[dto.type]} được tạo ở module riêng của nó.`);

    let notices: Notice[] = [];
    const created = await this.prisma.$transaction(async (tx) => {
      const request = await this.createIn(tx, dto, actor, actor.employeeId);
      if (dto.submit) notices = await this.submitIn(tx, request, actor);
      return request;
    });

    await this.engine.dispatch(notices, actor);
    return this.detail(user, created.id);
  }

  async creationTargets(user: AuthenticatedUser, q: string) {
    const scope = await requestCreationScope(this.prisma, this.dataScope, user);
    if (!scope) return { allowed: false, types: [], employees: [] };
    const rules = await readRequestRules(this.prisma);
    const types = [...ON_BEHALF_TYPES].filter((type) => this.registry.get(type) && !(isRuledRequest(type) && !rules.types[type].enabled));
    if (!q) return { allowed: true, types, employees: [] };
    const employees = await this.prisma.employee.findMany({
      where: {
        AND: [
          this.dataScope.employeeWhere(scope),
          { id: { not: user.account!.employeeId! }, status: { in: ["active", "onboarding", "offboarding"] } },
          { OR: [{ code: { contains: q, mode: "insensitive" } }, { fullName: { contains: q, mode: "insensitive" } }] }
        ]
      },
      select: { id: true, code: true, fullName: true, department: { select: { name: true } } },
      orderBy: [{ fullName: "asc" }, { code: "asc" }],
      take: 25
    });
    return { allowed: true, types, employees };
  }

  async createOnBehalf(user: AuthenticatedUser, dto: CreateOnBehalfDto) {
    const actor = this.actor(user);
    const scope = await requestCreationScope(this.prisma, this.dataScope, user);
    if (!scope) throw new ForbiddenException("Bạn chưa có quyền tạo hộ đơn từ.");
    if (!ON_BEHALF_TYPES.has(dto.type) || !this.registry.get(dto.type)) {
      throw new BadRequestException("Loại đơn này không hỗ trợ tạo hộ.");
    }

    const ids = [...new Set(dto.employeeIds)].sort();
    const notices: Notice[] = [];
    const created = await this.prisma.$transaction(async (tx) => {
      const targets = await tx.employee.findMany({
        where: { AND: [
          this.dataScope.employeeWhere(scope),
          { id: { in: ids, not: actor.employeeId }, status: { in: ["active", "onboarding", "offboarding"] } }
        ] },
        select: { id: true, code: true }
      });
      if (targets.length !== ids.length) throw new ForbiddenException("Có nhân viên ngoài phạm vi tạo hộ hoặc đã ngừng làm việc.");
      const requests: Request[] = [];
      for (const target of targets) {
        try {
          requests.push(await this.createIn(tx, dto, actor, target.id));
        } catch (error) {
          if (error instanceof BadRequestException) throw new BadRequestException(`${target.code}: ${error.message}`);
          throw error;
        }
      }
      if (dto.submit) {
        for (const request of requests) notices.push(...await this.submitIn(tx, request, actor));
      }
      return requests;
    }, { timeout: 25_000 });
    await this.engine.dispatch(notices, actor);
    return created.map((request) => ({ id: request.id, code: request.code }));
  }

  async submitOnBehalf(user: AuthenticatedUser, requestIds: string[]) {
    const actor = this.actor(user);
    const scope = await requestCreationScope(this.prisma, this.dataScope, user);
    if (!scope) throw new ForbiddenException("Bạn chưa có quyền gửi đơn tạo hộ.");
    const ids = [...new Set(requestIds)].sort();
    const notices: Notice[] = [];
    const submitted = await this.prisma.$transaction(async (tx) => {
      const requests = await tx.request.findMany({
        where: {
          id: { in: ids },
          requesterId: { not: actor.employeeId },
          requester: this.dataScope.employeeWhere(scope),
          actions: { some: { action: "create", actorId: actor.employeeId } }
        },
        orderBy: { id: "asc" }
      });
      if (requests.length !== ids.length) throw new ForbiddenException("Có đơn được lập bởi người khác hoặc ngoài phạm vi quản lý.");
      for (const request of requests) {
        if (request.status !== "draft") throw new ConflictException("Chỉ gửi được đơn tạo hộ đang ở trạng thái nháp.");
        notices.push(...await this.submitIn(tx, request, actor));
      }
      return requests;
    }, { timeout: 25_000 });
    await this.engine.dispatch(notices, actor);
    return submitted.map((request) => ({ id: request.id, code: request.code }));
  }

  private async createIn(tx: Tx, dto: CreateRequestDto, actor: EngineActor, requesterId: string) {
    const { formExtras: inputExtras, ...input } = dto.payload;
    const handler = this.registry.require(dto.type);
    await assertRequestTypeEnabled(tx, dto.type);
    const { payload, summary } = await handler.prepare(input, { tx, requesterId, actorId: actor.employeeId });
    const dates = handler.affectedDates?.({ type: dto.type, payload } as unknown as Request) ?? [];
    await assertRequestsOpen(tx, dates, requesterId);
    await assertRequestTiming(tx, dto.type, requesterId, [summary.fromDate], dates);
    const formExtras = await prepareRequestFormExtras(tx, dto.type, inputExtras, actor.employeeId);
    const request = await tx.request.create({
      data: {
        code: await this.nextCode(tx, dto.type),
        type: dto.type,
        subType: summary.subType ?? null,
        requesterId,
        status: "draft",
        title: summary.title,
        payload: (formExtras ? { ...payload, formExtras } : payload) as Prisma.InputJsonValue,
        fromDate: summary.fromDate ?? null,
        toDate: summary.toDate ?? null,
        quantity: summary.quantity ?? null,
        unit: summary.unit ?? null
      }
    });
    const onBehalf = requesterId !== actor.employeeId;
    await this.setFollowers(tx, request.id, dto.followerIds ?? [], requesterId);
    await tx.approvalAction.create({ data: {
      requestId: request.id,
      actorId: actor.employeeId,
      action: "create",
      ...(onBehalf ? { data: { onBehalf: true, requesterId } } : {})
    } });
    await this.writeAudit(tx, "request.create", request, actor, onBehalf ? { onBehalf: true, requesterId } : {});
    return request;
  }

  // LV-38: a draft becomes a request now, so it must still be in time. A returned one was created before.
  private async submitIn(tx: Tx, request: Request, actor: EngineActor) {
    const draft = request.status === "draft";
    if (draft) await assertRequestTypeEnabled(tx, request.type);
    if (draft || request.status === "returned") {
      await assertRequestTiming(tx, request.type, request.requesterId, draft ? [request.fromDate] : [], this.registry.get(request.type)?.affectedDates?.(request) ?? []);
      await assertRequestDescription(tx, request.type, request.payload);
      await assertAttendanceSubmission(tx, request.type, request.payload);
    }
    return this.engine.submit(tx, request, actor);
  }

  // LV-05: editing an untouched calendar submission replaces its pending round atomically.
  async update(user: AuthenticatedUser, id: string, dto: UpdateRequestDto) {
    const actor = this.actor(user);
    const notices: Notice[] = [];
    await this.prisma.$transaction(async (tx) => {
      const original = await this.own(tx, id, actor);
      const revising = original.status === "pending" && isCalendarRequest(original.type);
      if (!revising && original.status !== "draft" && original.status !== "returned") throw new ConflictException("Đơn này không còn sửa được.");
      if ((revising || dto.version !== undefined) && dto.version !== original.version) throw this.staleError();
      // Release the previous leave reservation before validating the replacement.
      // A rejected edit rolls back the reservation, approval steps and request together.
      const withdrawal = revising ? await this.engine.withdrawIn(tx, original, actor, "edit") : null;
      const request = withdrawal?.request ?? original;

      const handler = this.registry.require(request.type);
      if (handler.internalOnly) throw new ForbiddenException(`${REQUEST_TYPE_LABEL[request.type as keyof typeof REQUEST_TYPE_LABEL] ?? "Đơn này"} được sửa ở module riêng của nó.`);
      const { formExtras: inputExtras, ...input } = dto.payload;
      const { payload, summary } = await handler.prepare(input, { tx, requesterId: request.requesterId, actorId: actor.employeeId, requestId: id });
      const dates = handler.affectedDates?.({ ...request, payload } as unknown as Request) ?? [];
      await assertRequestsOpen(tx, [...(handler.affectedDates?.(request)??[]), ...dates], request.requesterId);
      // LV-38: a returned request keeps the window it was created in, unless its dates move or late edits are blocked.
      const { blockLateEdit } = await readRequestRules(tx);
      const starts = request.status === "draft" ? [summary.fromDate]
        : blockLateEdit ? [request.fromDate, summary.fromDate]
        : request.fromDate?.getTime() === summary.fromDate?.getTime() ? [] : [summary.fromDate];
      await assertRequestTiming(tx, request.type, request.requesterId, starts, dates);
      const formExtras = await prepareRequestFormExtras(tx, request.type, inputExtras, actor.employeeId, request);
      const result = await tx.request.updateMany({
        where: { id, version: request.version },
        data: {
          subType: summary.subType ?? null,
          title: summary.title,
          payload: (formExtras ? { ...payload, formExtras } : payload) as Prisma.InputJsonValue,
          fromDate: summary.fromDate ?? null,
          toDate: summary.toDate ?? null,
          quantity: summary.quantity ?? null,
          unit: summary.unit ?? null,
          version: { increment: 1 }
        }
      });
      if (result.count === 0) throw this.staleError();
      if (dto.followerIds) await this.setFollowers(tx, id, dto.followerIds, actor.employeeId, true);
      await this.writeAudit(tx, "request.update", { ...request, version: request.version + 1 }, actor,
        withdrawal ? { previousRound: original.round, previousVersion: original.version } : {});
      if (withdrawal) {
        const edited = await tx.request.findUniqueOrThrow({ where: { id } });
        notices.push(...withdrawal.notices, ...await this.submitIn(tx, edited, actor));
      }
    });
    if (notices.length) await this.engine.dispatch(notices, actor);
    return this.detail(user, id);
  }

  async submit(user: AuthenticatedUser, id: string) {
    const actor = this.actor(user);
    let notices: Notice[] = [];
    await this.prisma.$transaction(async (tx) => {
      const request = await this.own(tx, id, actor);
      notices = await this.submitIn(tx, request, actor);
    });
    await this.engine.dispatch(notices, actor);
    return this.detail(user, id);
  }

  async recall(user: AuthenticatedUser, id: string) {
    await this.engine.recall(id, this.actor(user));
    return this.detail(user, id);
  }

  async cancel(user: AuthenticatedUser, id: string, reason?: string) {
    const actor = this.actor(user);
    const request = await this.find(id);
    const asManager = await this.inScope(user, REQUEST_MANAGE_PERMISSIONS, request.requesterId);
    await this.engine.cancel(id, actor, reason, asManager);
    return this.detail(user, id);
  }

  async decide(user: AuthenticatedUser, stepId: string, action: "approve" | "reject" | "return", reason?: string, version?: number, approvalInput?: unknown) {
    const request = await this.engine.decide(stepId, { ...this.actor(user), session: user }, action, reason, version, approvalInput);
    return this.detail(user, request.id);
  }

  async forward(user: AuthenticatedUser, stepId: string, dto: ForwardApprovalDto) {
    await this.engine.forward(stepId, this.actor(user), dto.employeeId, dto.version, dto.reason);
    return { stepId };
  }

  async bulk(user: AuthenticatedUser, dto: BulkApprovalDto) {
    const actor = { ...this.actor(user), session: user };
    const results = [];
    for (const item of dto.items) {
      try {
        const request = await this.engine.decide(item.stepId, actor, dto.action, dto.reason, item.version);
        results.push({ stepId: item.stepId, ok: true as const, requestId: request.id });
      } catch (error) {
        const status = error instanceof HttpException ? error.getStatus() : 500;
        const reason = error instanceof HttpException && status < 500 ? error.message : "Không xử lý được đơn. Vui lòng thử lại.";
        results.push({ stepId: item.stepId, ok: false as const, status, reason });
      }
    }
    return results;
  }

  async participants(user: AuthenticatedUser) {
    return directoryParticipants(this.prisma, user);
  }

  async updateFollowers(user: AuthenticatedUser, id: string, dto: RequestFollowersDto) {
    const actor = this.actor(user);
    await this.prisma.$transaction(async (tx) => {
      const request = await this.own(tx, id, actor);
      const result = await tx.request.updateMany({ where: { id, version: dto.version }, data: { version: { increment: 1 } } });
      if (result.count === 0) throw this.staleError();
      await this.setFollowers(tx, id, dto.employeeIds, actor.employeeId, true);
      await this.writeAudit(tx, "request.followers", { ...request, version: request.version + 1 }, actor, { employeeIds: dto.employeeIds });
    });
    return this.detail(user, id);
  }

  // LV-03 + AP-14.
  async list(user: AuthenticatedUser, query: RequestListQueryDto) {
    const box = query.box ?? "mine";
    const me = user.account?.employeeId ?? null;
    const workspace = Boolean(query.workspace);
    const includeCounts = query.workspace === "1";
    const needsScope = includeCounts || scopeRestrictedBoxes.includes(box);
    const scope = needsScope ? await this.hrScope(user, REQUEST_VIEW_PERMISSIONS) : null;
    if (scopeRestrictedBoxes.includes(box) && !scope) throw new ForbiddenException("Bạn không có quyền xem đơn của người khác.");
    if (!me && !workspace && box !== "all") return paginated([], 0, query);

    const departmentId = scope && me && (includeCounts || box === "department")
      ? (await this.prisma.employee.findUnique({ where: { id: me }, select: { departmentId: true } }))?.departmentId
      : null;
    const submitted: Prisma.RequestWhereInput = {
      status: { not: "draft" },
      ...(scope && scope.level !== "company" && { requester: this.dataScope.employeeWhere(scope) })
    };
    const restrictions: Record<RequestBox, Prisma.RequestWhereInput> = {
      all: scope ? submitted : noRequests,
      department: scope && departmentId ? { AND: [submitted, { requester: { departmentId } }] } : noRequests,
      mine: me ? { requesterId: me } : noRequests,
      to_approve: me ? { status: "pending", OR: [
        { steps: { some: { status: "active", assignees: { some: { employeeId: me, status: "pending" } } } } },
        { supremeApproverIds: { has: me } }
      ] } : noRequests,
      processed: me ? { OR: [
        { steps: { some: { assignees: { some: { employeeId: me, status: { not: "pending" } } } } } },
        { actions: { some: { actorId: me, action: { in: ["supreme_approve", "supreme_reject"] } } } }
      ] } : noRequests,
      following: me ? { followers: { some: { employeeId: me } }, status: { not: "draft" } } : noRequests
    };

    const filters: Prisma.RequestWhereInput[] = [];
    if (query.type) filters.push({ type: query.type });
    if (query.year) {
      filters.push({ createdAt: { gte: new Date(Date.UTC(query.year, 0, 1) - vietnamOffset), lt: new Date(Date.UTC(query.year + 1, 0, 1) - vietnamOffset) } });
    }
    if (query.created) {
      const time = Date.parse(`${query.created}T00:00:00+07:00`);
      filters.push({ createdAt: { gte: new Date(time), lt: new Date(time + 86_400_000) } });
    }
    const department = query.department?.trim();
    const position = query.position?.trim();
    if (department) filters.push({ requester: { department: { name: { contains: department, mode: "insensitive" } } } });
    if (position) filters.push({ requester: { position: { name: { contains: position, mode: "insensitive" } } } });
    if (query.from) filters.push({ OR: [{ toDate: { gte: new Date(`${query.from}T00:00:00.000Z`) } }, { toDate: null }] });
    if (query.to) filters.push({ OR: [{ fromDate: { lte: new Date(`${query.to}T00:00:00.000Z`) } }, { fromDate: null }] });
    if (query.q?.trim()) {
      const contains = { contains: query.q.trim(), mode: "insensitive" as const };
      filters.push({ OR: [{ code: contains }, { title: contains }, { requester: { fullName: contains } }, { requester: { code: contains } }] });
    }

    if (query.labels) filters.push({ labelIds: query.labelMatch === "all" ? { hasEvery: query.labels } : { hasSome: query.labels } });

    const states: Prisma.RequestWhereInput[] = [];
    if (query.status) states.push({ status: query.status });
    if (query.statusGroup === "not_approved") states.push({ status: declinedStatuses });
    const where: Prisma.RequestWhereInput = { AND: [restrictions[box], ...filters, ...states] };
    const tabs: [string, Prisma.RequestWhereInput][] = [
      ["to_approve", restrictions.to_approve], ["mine", restrictions.mine], ["following", restrictions.following], ["processed", restrictions.processed],
      ...(scope ? [
        ["all", restrictions.all], ["department", restrictions.department],
        ["waiting", { AND: [submitted, { status: "pending" }] }],
        ["approved", { AND: [submitted, { status: "approved" }] }],
        ["not_approved", { AND: [submitted, { status: declinedStatuses }] }]
      ] satisfies [string, Prisma.RequestWhereInput][] : [])
    ];
    const { skip, take } = pageArgs(query);
    const includeProgress = query.progress === "1";
    const includeApproverOpinion = workspace && box === "all" && query.statusGroup === "not_approved";
    const [rows, total, counts] = await Promise.all([
      this.prisma.request.findMany({
        where,
        include: {
          ...LIST_INCLUDE,
          steps: includeProgress || workspace ? { select: LIST_INCLUDE.steps.select } : LIST_INCLUDE.steps,
          actions: includeApproverOpinion ? {
            where: { action: { in: ["reject", "auto_reject", "return"] } },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 1,
            select: { reason: true, stepId: true }
          } : false,
          ...(includeProgress ? { _count: { select: { followers: true } } } as const : {})
        },
        orderBy: [
          query.sort === "toDate" ? { toDate: { sort: query.order ?? "desc", nulls: "last" } }
            : sortArgs(query, ["createdAt", "submittedAt", "fromDate", "code"], "createdAt"),
          { id: "desc" }
        ],
        skip,
        take
      }),
      this.prisma.request.count({ where }),
      includeCounts ? Promise.all(tabs.map(async ([key, rule]) => [
        key, await this.prisma.request.count({ where: { AND: [rule, ...filters] } })
      ] as const)) : null
    ]);

    const labels = workspace ? await this.labelsById() : null;
    const manageScope = workspace ? await this.hrScope(user, REQUEST_MANAGE_PERMISSIONS) : null;
    const result = paginated(
      rows.map((row) => {
        const activeSteps = row.steps.filter((step) => step.status === "active");
        const currentStep = activeSteps[0];
        const openedSteps = includeProgress ? row.steps.filter((step) => step.round === row.round) : [];
        const decision = row.actions?.[0];
        const currentDecision = decision && row.steps.some((step) => step.id === decision.stepId && step.round === row.round);
        return {
          ...this.summary(row),
          requester: row.requester,
          currentStep: currentStep ? {
            id: currentStep.id,
            name: currentStep.name,
            dueAt: currentStep.dueAt,
            assignees: currentStep.assignees.map((item) => ({ ...item.employee, status: item.status }))
          } : null,
          myStepId: me ? (activeSteps.find((step) => step.assignees.some((item) => item.employeeId === me && item.status === "pending"))?.id ?? null) : null,
          ...(workspace ? {
            labels: row.labelIds.flatMap((id) => labels!.get(id) ?? []),
            canLabel: row.status !== "draft" && this.covers(manageScope, row.requester),
            reason: listReason(row),
            dates: listDates(row),
            approvers: [...new Set(row.steps.filter((step) => step.round === row.round &&
              (step.status === "active" || step.status === "approved" || step.status === "rejected")).flatMap(({ assignees }) =>
              assignees.map(({ employee }) => employee.fullName)))]
          } : {}),
          ...(includeApproverOpinion ? {
            approverOpinion: row.status !== "cancelled" && currentDecision ? decision.reason : null
          } : {}),
          ...(includeProgress ? {
            progress: {
              completed: openedSteps.filter((step) => step.status === "approved" || step.status === "skipped").length,
              opened: openedSteps.length,
              followers: row._count?.followers ?? 0
            }
          } : {})
        };
      }),
      total,
      query
    );
    return counts ? { ...result, counts: Object.fromEntries(counts) } : result;
  }

  // LV-04.
  async detail(user: AuthenticatedUser, id: string) {
    const request = await this.prisma.request.findUnique({ where: { id }, include: DETAIL_INCLUDE });
    if (!request) throw new NotFoundException("Không tìm thấy đơn.");
    const access = await this.access(user, request);
    if (!access.canView) throw new NotFoundException("Không tìm thấy đơn.");

    const me = user.account?.employeeId ?? null;
    const presentation = await this.registry.get(request.type)?.present?.(request, user);
    const myStep = me && presentation?.canDecide !== false
      ? request.steps.find((step) => step.status === "active" && step.assignees.some((item) => item.employeeId === me && item.status === "pending"))
      : undefined;
    const configured = request.workflowVersion ? parseFlow(request.workflowVersion.flowDefinition) : request.usedDefaultWorkflow ? defaultFlow() : null;
    const flow = configured ? withShiftConsent(configured, request) : null;
    const colleague = shiftConsentEmployee(request);
    const consentConfirmed = !colleague || request.steps.some((step) => step.nodeId === shiftConsentNode(request.id) && step.round === request.round &&
      step.assignees.some((assignee) => assignee.employeeId === colleague && assignee.status === "approved" && assignee.onBehalfOfId === null));
    const node = myStep ? flow?.nodes.find((item) => item.id === myStep.nodeId) : undefined;
    const followers = await this.prisma.employee.findMany({
      where: { id: { in: request.followers.map((item) => item.employeeId) } },
      select: { id: true, fullName: true, avatarUrl: true }
    });
    const isRequester = me === request.requesterId;
    const attachments = await this.attachments.list(user, request);
    const editable = request.status === "draft" || request.status === "returned";
    const pendingCalendar = request.status === "pending" && isCalendarRequest(request.type);
    const canRevise = pendingCalendar && awaitingFirstReview(request, request.steps);
    const canSubmitOnBehalf = Boolean(
      me && !isRequester && request.status === "draft" && access.createdIt &&
      ON_BEHALF_TYPES.has(request.type as RequestType) &&
      this.covers(await requestCreationScope(this.prisma, this.dataScope, user), request.requester)
    );
    const finalDecisionAllowed = consentConfirmed && presentation?.canDecide !== false && canMakeFinalDecision(request, me);
    const overtimeReview = request.type === "overtime" && (myStep || finalDecisionAllowed) ? {
      ...await overtimeReviewUsage(this.prisma, request),
      canRecordRows: myStep ? await this.engine.canCompleteStep(myStep.id, this.actor(user)) : false
    } : null;

    return {
      ...this.summary(request),
      payload: presentation?.payload ?? request.payload,
      overtimeReview,
      requester: request.requester,
      workflow: request.workflowVersion
        ? { id: request.workflowVersion.workflow.id, name: request.workflowVersion.workflow.name, version: request.workflowVersion.version }
        : null,
      workflowDiagram: flow ? {
        nodes: flow.nodes.map(({ id, type, label, x, y, approvalConfig, conditionConfig, notificationConfig }) => ({
          id,
          type,
          label: type === "approval" ? approvalConfig?.name || label
            : type === "condition" ? conditionConfig?.name || label
            : type === "notification" ? notificationConfig?.title || label
            : label,
          x: x ?? (type === "start" ? flow.startNodePosition?.x : undefined),
          y: y ?? (type === "start" ? flow.startNodePosition?.y : undefined)
        })),
        edges: flow.edges.map(({ source, target, branch }) => ({
          source, target, branch: branch === "success" || branch === "failure" ? branch : undefined
        }))
      } : null,
      steps: request.steps.map((step) => ({
        id: step.id,
        nodeId: step.nodeId,
        name: step.name,
        mode: step.mode,
        status: step.status,
        round: step.round,
        dueAt: step.dueAt,
        openedAt: step.openedAt,
        closedAt: step.closedAt,
        assignees: step.assignees.map((item) => ({
          ...item.employee,
          status: item.status,
          resolvedFrom: item.resolvedFrom,
          onBehalfOfId: item.onBehalfOfId,
          actedAt: item.actedAt
        }))
      })),
      followers: followers.map((person) => ({ ...person, source: request.followers.find((follower) => follower.employeeId === person.id)?.source })),
      attachments,
      permissions: {
        canMakeFinalDecision: finalDecisionAllowed,
        canForward: Boolean(myStep) && node?.approvalConfig?.allowForward !== false,
        canManageFollowers: isRequester,
        canAttach: isRequester && (editable || canRevise),
        canEdit: isRequester && (editable || canRevise) && request.type !== "profile_change" && request.type !== "shift_assignment_plan" && request.type !== "labor_contract",
        canSubmit: isRequester && editable,
        canSubmitOnBehalf,
        canRecall: isRequester && request.status === "pending" && (pendingCalendar ? canRevise :
          !request.steps.some(step => step.status === "active" && step.assignees.some(item => item.status !== "pending"))),
        canCancel: presentation?.canCancel !== false && (
          (isRequester && (editable || (request.status === "pending" && (!pendingCalendar || canRevise)))) ||
          (access.canManage && !["rejected", "cancelled"].includes(request.status) && (request.type !== "profile_change" || request.status !== "approved"))
        ),
        myStepId: myStep?.id ?? null,
        canReturn: Boolean(myStep) && node?.approvalConfig?.allowReturn !== false,
        canComment: access.canComment
      }
    };
  }

  async finalDecision(user: AuthenticatedUser, id: string, dto: FinalRequestDecisionDto) {
    await this.engine.finalDecision(id, { ...this.actor(user), session: user }, dto.action, dto.version, dto.reason, dto.approvalInput);
    return this.detail(user, id);
  }

  // AP-19: steps, actions and comments in order.
  async timeline(user: AuthenticatedUser, id: string) {
    const request = await this.find(id);
    const access = await this.access(user, request);
    if (!access.canView) throw new NotFoundException("Không tìm thấy đơn.");
    const [actions, comments] = await Promise.all([
      this.prisma.approvalAction.findMany({ where: { requestId: id }, include: { step: { select: { id: true, name: true, round: true } } }, orderBy: { createdAt: "asc" } }),
      this.prisma.requestComment.findMany({ where: { requestId: id, ...visibleComment }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })
    ]);
    const [files, { commentEditLimitHours }] = await Promise.all([
      commentAttachments(this.prisma, comments.map(item => item.id), COMMENT_FILE),
      comments.length ? readCommentSettings(this.prisma) : { commentEditLimitHours: 0 }
    ]);
    const writer = access.canComment ? user.account?.employeeId ?? null : null;
    const people = await this.prisma.employee.findMany({
      where: { id: { in: [...new Set([...actions.map((item) => item.actorId), ...comments.map((item) => item.authorId)].filter((value): value is string => Boolean(value)))] } },
      select: { id: true, fullName: true, avatarUrl: true }
    });
    const byId = new Map(people.map((person) => [person.id, person]));

    return [
      ...actions.map((action) => ({
        kind: "action" as const,
        id: action.id,
        action: action.action,
        actorType: action.actorType,
        actor: action.actorId ? (byId.get(action.actorId) ?? null) : null,
        step: action.step,
        reason: action.reason,
        data: action.data,
        at: action.createdAt
      })),
      ...comments.map((comment) => ({ kind: "comment" as const, id: comment.id, author: byId.get(comment.authorId) ?? null,
        parentId: comment.parentId, updatedAt: comment.updatedAt, editedAt: comment.editedAt,
        ...commentRights(comment, writer, commentEditLimitHours),
        body: comment.body, bodyHtml: comment.bodyHtml, attachments: files.get(comment.id) ?? [], at: comment.createdAt }))
    ].sort((left, right) => left.at.getTime() - right.at.getTime());
  }

  // LV-07.
  async comments(user: AuthenticatedUser, id: string) {
    const request = await this.find(id);
    const access = await this.access(user, request);
    if (!access.canView) throw new NotFoundException("Không tìm thấy đơn.");
    const comments = await this.prisma.requestComment.findMany({ where: { requestId: id, ...visibleComment }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    const people = await this.prisma.employee.findMany({ where: { id: { in: comments.map((item) => item.authorId) } }, select: { id: true, fullName: true, avatarUrl: true } });
    const byId = new Map(people.map((person) => [person.id, person]));
    const [files, { commentEditLimitHours }] = await Promise.all([
      commentAttachments(this.prisma, comments.map(item => item.id), COMMENT_FILE),
      comments.length ? readCommentSettings(this.prisma) : { commentEditLimitHours: 0 }
    ]);
    const writer = access.canComment ? user.account?.employeeId ?? null : null;
    return comments.map((comment) => ({ ...comment, ...commentRights(comment, writer, commentEditLimitHours), attachments: files.get(comment.id) ?? [], author: byId.get(comment.authorId) ?? null }));
  }

  async canReadComment(user: AuthenticatedUser, commentId: string) {
    const comment = await this.prisma.requestComment.findUnique({ where: { id: commentId, ...visibleComment }, select: { request: true } });
    return Boolean(comment && (await this.access(user, comment.request)).canView);
  }

  // Approval and follower changes lock this row too. Re-evaluate the workflow and
  // audience after staging any uploads, while the request cannot change state.
  private async writableDiscussion(user: AuthenticatedUser, id: string, tx?: Tx) {
    if (tx) await tx.$queryRaw`SELECT "id" FROM "Request" WHERE "id" = ${id} FOR UPDATE`;
    const request = await this.find(id, tx);
    const access = await this.access(user, request);
    if (!access.canView) throw new NotFoundException("Không tìm thấy đơn.");
    if (!access.canComment) throw new ForbiddenException("Đơn này không cho phép thảo luận thêm.");
    return request;
  }

  async addComment(user: AuthenticatedUser, id: string, body: string, html?: string,
    uploads: Express.Multer.File[] = [], parentId?: string) {
    const actor = this.actor(user);
    const accountId = actor.accountId;
    if (!accountId) throw new ForbiddenException();
    const record = { kind: "request", id } as const;
    await this.writableDiscussion(user, id);
    await replyRoot(this.prisma, record, parentId);
    const draft = await prepareComment(this.prisma, this.storage, COMMENT_FILE, body, html, uploads);
    return this.prisma.$transaction(async tx => {
      const request = await this.writableDiscussion(user, id, tx);
      const root = await replyRoot(tx, record, parentId);
      const created = await tx.requestComment.create({
        data: { ...draft.data, requestId: id, authorId: actor.employeeId, ...(root ? { parentId: root } : {}) }
      });
      await draft.publish(tx, accountId);
      await this.writeAudit(tx, root ? "request.comment.reply" : "request.comment", request, actor, {
        commentId: created.id, fileIds: draft.fileIds, ...(root ? { parentId: root, repliedToId: parentId } : {})
      });
      // Return the persisted message with the same rights and ready files as the timeline.
      const author = await tx.employee.findUnique({
        where: { id: created.authorId }, select: { fullName: true, avatarUrl: true }
      });
      const { commentEditLimitHours } = await readCommentSettings(tx);
      const attachments = draft.fileIds.length
        ? (await commentAttachments(tx, [created.id], COMMENT_FILE)).get(created.id) ?? [] : [];
      return { ...created, author, attachments, ...commentRights(created, actor.employeeId, commentEditLimitHours) };
    });
  }

  async changeComment(user: AuthenticatedUser, id: string, commentId: string, version: string,
    edit?: EditRecordCommentDto, uploads: Express.Multer.File[] = []) {
    const actor = this.actor(user);
    if (!actor.accountId) throw new ForbiddenException();
    let request = await this.writableDiscussion(user, id);
    return changeRecordComment(this.prisma, this.storage, { kind: "request", id }, actor.employeeId,
      actor.accountId, commentId, version, edit, uploads,
      async tx => { request = await this.writableDiscussion(user, id, tx); },
      (tx, details) => this.writeAudit(tx, edit ? "request.comment.edit" : "request.comment.delete", request, actor, details)
    );
  }

  private async access(user: AuthenticatedUser, request: Request & { workflowVersion?: { settings: Prisma.JsonValue } | null }) {
    const me = user.account?.employeeId ?? null;
    let involved = me === request.requesterId || Boolean(me && request.status !== "draft" &&
      isRequestWorkflowType(request.type) && request.supremeApproverIds?.includes(me));
    if (!involved && me) {
      const [assigned, following] = await Promise.all([
        this.prisma.approvalAssignee.count({ where: { employeeId: me, step: { requestId: request.id } } }),
        this.prisma.requestFollower.count({ where: { employeeId: me, requestId: request.id } })
      ]);
      involved = assigned > 0 || following > 0;
    }
    // Whoever created it for someone else still sees it, also when everyone may do so (LV-40).
    const createdIt = Boolean(me && me !== request.requesterId && await this.prisma.approvalAction.count({ where: { requestId: request.id, actorId: me, action: "create" } }));
    const canManage = await this.inScope(user, REQUEST_MANAGE_PERMISSIONS, request.requesterId);
    const canView = involved || createdIt || canManage || (request.status !== "draft" && (await this.inScope(user, REQUEST_VIEW_PERMISSIONS, request.requesterId)));
    const settings = (request.workflowVersion?.settings ?? {}) as { allowDiscussionAfterApproved?: boolean };
    const discussionClosed = request.status === "approved" && settings.allowDiscussionAfterApproved === false;
    return { canView, canManage, createdIt, canComment: canView && Boolean(me) && !discussionClosed && request.status !== "draft" };
  }

  // The account's scope for these permissions, or null when it holds none of them.
  private async hrScope(user: AuthenticatedUser, keys: readonly string[]): Promise<ResolvedScope | null> {
    const account = user.account;
    if (!account) return null;
    if (account.adminRole !== "system_admin") {
      const grants = await this.dataScope.grantsFor(account.id, keys);
      if (grants.length === 0) return null;
    }
    return this.dataScope.resolve(user, keys);
  }

  private async inScope(user: AuthenticatedUser, keys: readonly string[], employeeId: string) {
    const scope = await this.hrScope(user, keys);
    if (!scope) return false;
    if (scope.level === "company") return true;
    if (scope.employeeIds.includes(employeeId)) return true;
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { departmentId: true } });
    return Boolean(employee && scope.departmentIds.includes(employee.departmentId));
  }

  private covers(scope: ResolvedScope | null, person: { id: string; department: { id: string } }) {
    return Boolean(scope && (scope.level === "company" || scope.employeeIds.includes(person.id) || scope.departmentIds.includes(person.department.id)));
  }

  // LV-40: the labels of Cài đặt chung → Cài đặt nhãn. Deleted ones simply stop showing.
  private async labelsById() {
    return new Map((await readCatalog(this.prisma, "label")).map(({ id, name, color, active }) => [id, { id, name, color: color!, active }]));
  }

  async labels(user: AuthenticatedUser) {
    return {
      items: [...(await this.labelsById()).values()],
      canAssign: Boolean(await this.hrScope(user, REQUEST_MANAGE_PERMISSIONS))
    };
  }

  async setLabels(user: AuthenticatedUser, id: string, labelIds: string[]) {
    const actor = this.actor(user);
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Request" WHERE "id" = ${id} FOR UPDATE`;
      const request = await tx.request.findUnique({ where: { id } });
      if (!request || request.status === "draft" || !(await this.inScope(user, REQUEST_MANAGE_PERMISSIONS, request.requesterId))) throw new NotFoundException("Không tìm thấy đơn.");
      const known = new Map((await readCatalog(tx, "label")).map((item) => [item.id, item]));
      const next = [...new Set(labelIds)];
      if (next.some((item) => !known.has(item) || (!known.get(item)!.active && !request.labelIds.includes(item)))) throw new BadRequestException("Nhãn không tồn tại hoặc đã ngừng sử dụng.");
      await tx.request.update({ where: { id }, data: { labelIds: next } });
      await this.writeAudit(tx, "request.labels", request, actor, { before: request.labelIds, labelIds: next });
    });
    return { id, labelIds };
  }

  private summary(request: Request) {
    return {
      id: request.id,
      code: request.code,
      type: request.type,
      typeLabel: isRequestType(request.type) ? REQUEST_TYPE_LABEL[request.type] : request.type,
      subType: request.subType,
      status: request.status,
      title: request.title,
      fromDate: dateOnly(request.fromDate),
      toDate: dateOnly(request.toDate),
      quantity: request.quantity === null ? null : Number(request.quantity),
      unit: request.unit,
      round: request.round,
      version: request.version,
      needsAttention: request.needsAttention,
      usedDefaultWorkflow: request.usedDefaultWorkflow,
      submittedAt: request.submittedAt,
      decidedAt: request.decidedAt,
      cancelReason: request.cancelReason,
      createdAt: request.createdAt
    };
  }

  private async setFollowers(tx: Tx, requestId: string, employeeIds: string[], requesterId: string, replace = false) {
    const ids = [...new Set(employeeIds.filter((item) => item && item !== requesterId))];
    if (replace) await tx.requestFollower.deleteMany({ where: { requestId, source: "requester_choice", employeeId: { notIn: ids } } });
    if (ids.length === 0) return;
    const existing = await tx.employee.count({ where: { id: { in: ids } } });
    if (existing !== ids.length) throw new BadRequestException("Có người theo dõi không tồn tại.");
    await tx.requestFollower.createMany({ data: ids.map((employeeId) => ({ requestId, employeeId, source: "requester_choice" })), skipDuplicates: true });
  }

  private async nextCode(tx: Tx, type: RequestType) {
    const [row] = await tx.$queryRaw<Array<{ value: bigint }>>`SELECT nextval('request_code_seq') AS value`;
    return `${REQUEST_CODE_PREFIX[type]}-${companyYear()}-${String(row.value).padStart(6, "0")}`;
  }

  private async own(tx: Tx, id: string, actor: EngineActor) {
    const request = await tx.request.findUnique({ where: { id } });
    if (!request) throw new NotFoundException("Không tìm thấy đơn.");
    if (request.requesterId !== actor.employeeId) throw new ForbiddenException("Chỉ người tạo đơn được làm việc này.");
    return request;
  }

  private async find(id: string, db: Tx = this.prisma) {
    const request = await db.request.findUnique({ where: { id }, include: { workflowVersion: { select: { settings: true } } } });
    if (!request) throw new NotFoundException("Không tìm thấy đơn.");
    return request;
  }

  private actor(user: AuthenticatedUser): EngineActor {
    const employeeId = user.account?.employeeId;
    if (!employeeId) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự nên chưa dùng được đơn từ.");
    return { employeeId, accountId: user.account?.id };
  }

  private staleError() {
    return new ConflictException("Đơn đã được thay đổi ở nơi khác. Hãy tải lại.");
  }

  private async writeAudit(tx: Tx, action: string, request: Request, actor: EngineActor, extra: Record<string, unknown> = {}) {
    await tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: actor.employeeId,
        action,
        entityType: "Request",
        entityId: request.id,
        afterValue: JSON.parse(JSON.stringify({ code: request.code, type: request.type, status: request.status, version: request.version, ...extra })) as Prisma.InputJsonValue
      }
    });
  }
}
