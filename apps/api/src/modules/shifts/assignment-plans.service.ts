import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { AuditService } from "../../common/audit/audit.service";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { AttendancePeriodService } from "../attendance/attendance-period.service";
import { localDate, addDays } from "../attendance/engine/zoned-time";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";
import { mobilePlanHours, saveMobilePlanHours } from "./mobile-plan-hours";
import { planApprovalSelect, ShiftPlanApprovalService } from "./shift-plan-approval.service";
import { validatePlan, planPersonSelect, planScopeContains, type PlanConfig } from "./assignment-plan";


const db = (date: string) => new Date(`${date}T00:00:00Z`);
@Injectable()
export class AssignmentPlansService {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly audit: AuditService, private readonly recalc: AttendanceRecalcService, private readonly periods: AttendancePeriodService, private readonly approvals: ShiftPlanApprovalService) {}

  async options(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const [employees, departments, positions, jobTitles] = await Promise.all([
      this.prisma.employee.findMany({ where: { AND: [this.scopes.employeeWhere(scope), { status: { not: "resigned" } }] }, select: { ...planPersonSelect, department: { select: { id: true, name: true } }, position: { select: { id: true, name: true } } }, orderBy: { code: "asc" } }),
      this.prisma.department.findMany({ where: scope.level === "company" ? {} : { id: { in: scope.departmentIds } }, select: { id: true, code: true, name: true } }),
      this.prisma.jobPosition.findMany({ where: { status: "active" }, select: { id: true, name: true } }),
      this.prisma.jobTitle.findMany({ where: { status: "active" }, select: { id: true, name: true } })
    ]);
    return { employees, departments, positions, jobTitles };
  }

  async files(user: AuthenticatedUser) {
    return this.prisma.storedFile.findMany({ where: { uploadedById: user.account!.id, purpose: "shift_plan_attachment", status: "ready" }, select: { id: true, fileName: true, size: true }, orderBy: { createdAt: "desc" }, take: 100 });
  }

  async find(user: AuthenticatedUser, id: string) {
    const plan = await this.prisma.shiftAssignmentPlan.findUnique({ where: { id }, include: { approvalLink: { include: { request: { select: planApprovalSelect } } } } });
    if (!plan || (plan.config as { sourceRequestId?: string } | null)?.sourceRequestId) throw new NotFoundException("Không tìm thấy phân ca.");
    const scope = await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const previous = plan.scope as { level: string; departmentIds?: string[]; employeeIds?: string[] };
    if (!planScopeContains(scope, previous)) throw new NotFoundException("Phân ca không còn trong phạm vi của bạn.");
    const files = await this.prisma.storedFile.findMany({ where: { id: { in: (plan.config as unknown as PlanConfig).fileIds }, status: "ready" }, select: { id: true, fileName: true, size: true } });
    const { approvalLink, ...data } = plan;
    return { ...data, approvalRequest: approvalLink?.request ?? null, approvalRequestId: approvalLink?.requestId ?? null, files };
  }

  async history(user: AuthenticatedUser, id: string) {
    await this.find(user, id);
    const history = await this.prisma.auditLog.findMany({
      where: { entityType: "ShiftAssignmentPlan", entityId: id, source: "domain" },
      select: { id: true, action: true, createdAt: true, employee: { select: { fullName: true } }, actorAccount: { select: { displayName: true } }, afterValue: true },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 100
    });
    return history.map(({ id: entryId, action, createdAt, employee, actorAccount, afterValue }) => {
      const reason = (afterValue as { reason?: unknown } | null)?.reason;
      return { id: entryId, action, createdAt, actor: employee?.fullName ?? actorAccount?.displayName ?? null, reason: typeof reason === "string" ? reason : null };
    });
  }

  // "Thêm tài liệu" on the right-click menu works on approved slips too: the schedule stays as it is.
  async addFiles(user: AuthenticatedUser, id: string, fileIds: string[]) {
    await this.find(user, id);
    const added = [...new Set(fileIds)];
    return this.prisma.$transaction(async (tx) => {
      const plan = await tx.shiftAssignmentPlan.findUniqueOrThrow({ where: { id } });
      const revision = await tx.shiftAssignmentPlan.findFirst({
        where: { supersedesId: id, approvalLink: { request: { status: { in: ["pending", "draft", "returned"] } } } }, select: { id: true }
      });
      // The revision replaces this slip once approved, attachments included.
      if (revision) throw new ConflictException("Phiếu đang có bản sửa chờ duyệt. Hãy thêm tài liệu vào bản sửa đó.");
      const config = plan.config as unknown as PlanConfig;
      const current = config.fileIds ?? [];
      const next = [...new Set([...current, ...added])];
      if (next.length > 20) throw new BadRequestException("Tối đa 20 tệp đính kèm.");
      const fresh = next.slice(current.length);
      const owned = await tx.storedFile.count({ where: { id: { in: fresh }, purpose: "shift_plan_attachment", status: "ready", uploadedById: user.account!.id } });
      if (owned !== fresh.length) throw new BadRequestException("Đính kèm không còn khả dụng hoặc không thuộc tài khoản hiện tại.");
      if (fresh.length) {
        // updatedAt decides which of two overlapping slips applies, so an attachment must not move it.
        const changed = await tx.shiftAssignmentPlan.updateMany({
          where: { id, updatedAt: plan.updatedAt },
          data: { config: { ...config, fileIds: next } as unknown as Prisma.InputJsonValue, updatedAt: plan.updatedAt }
        });
        if (!changed.count) throw new ConflictException("Phiếu đã được thay đổi. Tải lại trang rồi thêm tài liệu.");
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action: "shift_plan.add_files", entityType: "ShiftAssignmentPlan", entityId: id,
          beforeValue: { fileIds: current }, afterValue: { fileIds: next }
        } });
      }
      return { id, fileCount: next.length };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  // AT-58 theo Trial: chỉ xóa được phiếu chưa duyệt. Phiếu đang áp dụng phải hoàn duyệt trước.
  async remove(user: AuthenticatedUser, id: string, expectedUpdatedAt: string) {
    if (!Number.isFinite(Date.parse(expectedUpdatedAt))) throw new BadRequestException("Tải lại phiếu trước khi xóa.");
    const plan = await this.find(user, id);
    if (plan.updatedAt.toISOString() !== expectedUpdatedAt) throw new ConflictException("Phiếu đã được thay đổi. Tải lại trang trước khi xóa.");
    if (plan.active) throw new ConflictException("Phiếu đang áp dụng. Hãy hoàn duyệt phiếu trước khi xóa.");
    const request = plan.approvalRequest;
    if (request && request.status === "approved") throw new ConflictException("Phiếu đã duyệt không xóa được. Hãy hoàn duyệt phiếu trước.");
    const successor = await this.prisma.shiftAssignmentPlan.findFirst({ where: { supersedesId: id }, select: { id: true } });
    if (successor) throw new ConflictException("Phiếu này là bản gốc của một phiếu sửa. Xóa phiếu sửa trước.");
    if (request && ["draft", "pending", "returned"].includes(request.status)) await this.approvals.cancelForDelete(user, request.id, plan.title);
    await this.prisma.$transaction(async (tx) => {
      if (plan.approvalRequestId) await tx.shiftPlanApprovalLink.deleteMany({ where: { planId: id } });
      const removed = await tx.shiftAssignmentPlan.deleteMany({ where: { id, active: false, updatedAt: plan.updatedAt } });
      if (!removed.count) throw new ConflictException("Phiếu đã được thay đổi. Tải lại trang trước khi xóa.");
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action: "shift_plan.delete", entityType: "ShiftAssignmentPlan", entityId: id,
        beforeValue: { title: plan.title, config: plan.config as Prisma.InputJsonValue },
        afterValue: { approvalRequestId: plan.approvalRequestId ?? null }
      } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return { id, deleted: true };
  }

  withdraw(user: AuthenticatedUser, id: string, updatedAt: string, reason = "") {
    if (!Number.isFinite(Date.parse(updatedAt))) throw new BadRequestException("Tải lại phiếu trước khi hoàn duyệt.");
    return this.approvals.withdraw(user, id, new Date(updatedAt), reason.trim());
  }

  // A withdrawn slip no workflow is waiting on: approving puts what it holds back in force, or sends
  // it through the workflow there is now and decides the step this person was given.
  async approve(user: AuthenticatedUser, id: string, updatedAt: string, note = "") {
    const plan = await this.find(user, id);
    if (plan.active || !plan.withdrawnAt || (plan.approvalRequest && plan.approvalRequest.status !== "returned")) throw new ConflictException("Phiếu đã thay đổi. Hãy tải lại trang.");
    const saved = await this.save(user, plan.title, structuredClone(plan.config), id, updatedAt, { approving: true });
    const { active, approvalRequestId } = await this.find(user, id);
    if (!active && approvalRequestId) await this.approvals.approveOpenStep(user, approvalRequestId, note.trim());
    return saved;
  }

  async save(user: AuthenticatedUser, title: string, value: unknown, id?: string, expectedUpdatedAt?: string,
    { source, openedFileIds, approving = false }: { source?: "import"; openedFileIds?: string[]; approving?: boolean } = {}) {
    if (typeof title !== "string" || !title.trim() || title.length > 180) throw new BadRequestException("Nhập tiêu đề phân ca (tối đa 180 ký tự).");
    const config = validatePlan(value);
    if (config.mode === "fixed" && config.kind !== "mobile") {
      const dates = config.rows.map(row => row.date).sort(); config.from = dates[0]; config.to = dates[dates.length - 1];
    }
    const old = id ? await this.find(user, id) : null;
    // "Loại phân ca" is where the slip came from, never something the form may claim in its config.
    const origin = old ? (old.config as unknown as PlanConfig).source : source;
    delete config.source;
    if (origin) config.source = origin;
    const openedFiles = openedFileIds && new Set(openedFileIds);
    if (old && openedFiles && (old.config as unknown as PlanConfig).fileIds.some((fileId) => !openedFiles.has(fileId))) {
      throw new ConflictException("Phiếu vừa có thêm tài liệu. Tải lại trang trước khi lưu.");
    }
    const returned = !!old && !old.active && Boolean(old.approvalRequest && ["draft", "returned"].includes(old.approvalRequest.status));
    const withdrawn = !!old && !old.active && !old.approvalRequestId && Boolean(old.withdrawnAt);
    const pending = !!old && !old.active && old.approvalRequest?.status === "pending";
    // Like Trial: an approved slip is changed by withdrawing it first.
    if (old?.active) throw new ConflictException("Phiếu đã duyệt không sửa được. Hãy hoàn duyệt phiếu trước.");
    if (old?.approvalRequest?.status === "rejected") throw new ConflictException("Phiếu không được duyệt. Hãy hoàn duyệt phiếu trước khi sửa.");
    if (old && !returned && !withdrawn && !pending) throw new ConflictException("Phiếu đã được thay thế hoặc ngừng áp dụng.");
    if (old && expectedUpdatedAt !== old.updatedAt.toISOString()) throw new ConflictException("Phân ca đã được thay đổi. Tải lại trang trước khi lưu.");
    const scope = await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const options = await this.options(user);
    const employeeIds = [...new Set(config.rows.flatMap(r => r.employeeIds))];
    if (employeeIds.some(v => !options.employees.some(e => e.id === v))) throw new BadRequestException("Có nhân sự ngoài phạm vi được phân ca.");
    const check = (ids: string[], allowed: { id: string }[]) => ids.every(id => allowed.some(v => v.id === id));
    for (const group of config.conditions) for (const condition of group) {
      const catalog = condition.field === "departmentId" ? options.departments : condition.field === "positionId" ? options.positions : condition.field === "jobTitleId" ? options.jobTitles : condition.field === "managerId" ? options.employees : null;
      if (catalog && !["empty", "not_empty", "any"].includes(condition.operator) && !check(condition.values, catalog)) throw new BadRequestException("Điều kiện chứa đối tượng ngoài phạm vi hoặc đã ngừng hoạt động.");
    }
    for (const row of config.rows) if (config.kind === "mobile" && (!check([row.departmentId!], options.departments) || !check([row.positionId!], options.positions))) throw new BadRequestException("Phòng ban hỗ trợ/vị trí ngoài phạm vi.");
    for (const row of config.rows) {
      if (config.kind === "mobile") { row.departmentName = options.departments.find(d => d.id === row.departmentId)!.name; row.positionName = options.positions.find(p => p.id === row.positionId)!.name; }
      else { delete row.departmentId; delete row.positionId; delete row.departmentName; delete row.positionName; row.autoAttendance = false; }
    }
    const shiftIds = [...new Set(config.rows.flatMap(r => Object.values(r.slots).flat()).filter(v => !["off", "cancel", "auto"].includes(v)))];
    const mobileHours = mobilePlanHours(shiftIds, config.kind);
    const configuredIds = shiftIds.filter((id) => !mobileHours.has(id));
    const configuredShifts = await this.prisma.shift.findMany({ where: { id: { in: configuredIds }, status: "active" } });
    if (configuredShifts.length !== configuredIds.length) throw new BadRequestException("Chỉ phân được ca đang hoạt động.");
    const shifts = new Map(configuredShifts.map((shift) => [shift.id, { startMinute: shift.startMinute, endMinute: shift.endMinute }]));
    for (const [token, shift] of mobileHours) shifts.set(token, shift);
    // Multiple actual shifts may meet at an endpoint, but may not overlap (including night shifts).
    for (const row of config.rows) for (const values of Object.values(row.slots)) {
      const intervals = values.flatMap(id => { const s = shifts.get(id); return s ? [{ start: s.startMinute, end: s.endMinute <= s.startMinute ? s.endMinute + 1440 : s.endMinute }] : []; }).sort((a, b) => a.start - b.start);
      if (intervals.some((v, i) => i > 0 && v.start < intervals[i - 1].end)) throw new BadRequestException("Các ca trong cùng ngày bị trùng giờ làm việc.");
    }
    if (config.kind !== "groups") {
      const seen = new Map<string, string>();
      for (const row of config.rows) for (const employeeId of row.employeeIds) for (const [key, values] of Object.entries(row.slots)) {
        if (!values.length) continue;
        const cell = `${employeeId}:${config.mode === "fixed" ? row.date : key}`;
        const prior = seen.get(cell); const next = JSON.stringify([[...values].sort(),row.departmentId ?? null,row.positionId ?? null,row.autoAttendance ?? false]);
        if (prior && prior !== next) throw new BadRequestException("Một nhân sự có nhiều dòng phân ca mâu thuẫn.");
        seen.set(cell, next);
      }
    }
    const files = await this.prisma.storedFile.count({ where: { id: { in: config.fileIds }, purpose: "shift_plan_attachment", status: "ready", OR: [{ uploadedById: user.account!.id }, ...(old ? [{ id: { in: (old.config as unknown as PlanConfig).fileIds } }] : [])] } });
    if (files !== new Set(config.fileIds).size) throw new BadRequestException("Đính kèm không còn khả dụng hoặc không thuộc tài khoản hiện tại.");
    const policy = await this.prisma.attendancePolicy.findUnique({ where: { id: "default" } });
    const today = localDate(Date.now(), policy?.timezone ?? "Asia/Ho_Chi_Minh");
    if (config.kind !== "groups") for (const row of config.rows) for (const employeeId of row.employeeIds) {
      const person = options.employees.find(e => e.id === employeeId)!;
      const first = config.mode === "fixed" ? row.date : config.from; const last = config.mode === "fixed" ? row.date : config.to;
      const start = person.startDate ? localDate(person.startDate.getTime(), policy?.timezone ?? "Asia/Ho_Chi_Minh") : null;
      const end = person.endDate ? localDate(person.endDate.getTime(), policy?.timezone ?? "Asia/Ho_Chi_Minh") : null;
      if ((start && last && start > last) || (end && end < first)) throw new BadRequestException("Ngày phân ca nằm ngoài thời gian làm việc của nhân sự.");
    }
    const fixedDates = config.mode === "fixed" ? config.rows.map(r => r.date) : [];
    if (fixedDates.some(d => d < config.from || (config.to && d > config.to))) throw new BadRequestException("Ngày của dòng phải nằm trong thời gian phân ca.");
    const from = old && old.from < db(config.from) ? old.from.toISOString().slice(0, 10) : config.from;
    const until = !config.to || (old && !old.to) ? null : [config.to, old?.to?.toISOString().slice(0, 10) ?? config.to].sort().at(-1)!;
    const locked = await this.prisma.attendancePeriod.findFirst({ where: { status: "locked", month: { gte: from.slice(0, 7), ...(until ? { lte: until.slice(0, 7) } : {}) } } });
    if (locked) throw new BadRequestException(`Kỳ công ${locked.month} đã chốt. Không thể thay đổi lịch trong kỳ.`);
    if (policy?.shiftCreateAheadDays != null && (!config.to || config.to > addDays(config.from, policy.shiftCreateAheadDays))) throw new BadRequestException("Lịch vượt giới hạn xếp ca trước của chính sách. Chọn ngày kết thúc trong giới hạn.");
    if (old && !approving && policy?.shiftEditWindowDays != null && today > addDays(localDate(old.createdAt.getTime(), policy.timezone), policy.shiftEditWindowDays)) throw new BadRequestException("Đã hết thời hạn sửa phân ca.");
    await this.periods.assertOpen([from, until ?? today].filter(date => date >= from));
    // Plan and audit are atomic; version protects a form opened before another update.
    const outcome = await this.prisma.$transaction(async tx => {
      const locked = await tx.attendancePeriod.findFirst({ where: { status: "locked", month: { gte: from.slice(0, 7), ...(until ? { lte: until.slice(0, 7) } : {}) } } });
      if (locked) throw new BadRequestException(`Kỳ công ${locked.month} đã chốt.`);
      const needsApproval = returned || pending || await this.approvals.requiresApproval(tx);
      // Revisions made before editing required a withdrawal still replace their original.
      const previous = old?.supersedesId ? await tx.shiftAssignmentPlan.findUnique({ where: { id: old.supersedesId } }) : null;
      if (old?.supersedesId && (!previous?.active || !planScopeContains(scope, previous.scope as unknown as typeof scope))) {
        throw new ConflictException("Phiếu đang áp dụng đã thay đổi hoặc ngoài phạm vi của bạn.");
      }
      if (previous && !needsApproval) {
        const previousFrom = previous.from.toISOString().slice(0, 7);
        const previousTo = previous.to?.toISOString().slice(0, 7);
        const lockedPrevious = await tx.attendancePeriod.findFirst({
          where: { status: "locked", month: { gte: previousFrom, ...(previousTo ? { lte: previousTo } : {}) } }
        });
        if (lockedPrevious) throw new BadRequestException(`Kỳ công ${lockedPrevious.month} của phiếu cũ đã chốt.`);
      }
      await saveMobilePlanHours(tx, config, mobileHours, {
        ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action: "shift.create_from_mobile_plan", entityType: "Shift", entityId: ""
      });
      const data = { title: title.trim(), config: config as unknown as Prisma.InputJsonValue, scope: scope as unknown as Prisma.InputJsonValue, from: db(config.from), to: config.to ? db(config.to) : null };
      if (previous && !needsApproval) {
        // Only one version may apply.
        const replaced = await tx.shiftAssignmentPlan.updateMany({ where: { id: previous.id, active: true, updatedAt: previous.updatedAt }, data: { active: false, updatedAt: previous.updatedAt } });
        if (!replaced.count) throw new ConflictException("Phiếu đang áp dụng đã thay đổi.");
      }
      if (old) {
        const changed = await tx.shiftAssignmentPlan.updateMany({
          where: { id: old.id, active: false, updatedAt: old.updatedAt },
          data: { ...data, active: !needsApproval, withdrawnAt: null }
        });
        if (changed.count !== 1) throw new ConflictException("Phân ca đã được thay đổi. Tải lại trang trước khi lưu.");
      }
      const saved = old
        ? await tx.shiftAssignmentPlan.findUniqueOrThrow({ where: { id: old.id } })
        : await tx.shiftAssignmentPlan.create({ data: { ...data, active: !needsApproval, createdById: user.account!.id } });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action: approving && !needsApproval ? "shift_plan.approve" : old ? "shift_plan.update" : "shift_plan.create", entityType: "ShiftAssignmentPlan", entityId: saved.id,
        beforeValue: old ? { title: old.title, config: old.config } : Prisma.DbNull,
        afterValue: { title: saved.title, config: saved.config, pendingApproval: needsApproval }
      } });
      const notices = !needsApproval ? [] : returned && old?.approvalRequestId
        ? await this.approvals.resubmit(tx, saved, old.approvalRequestId, user, previous?.updatedAt)
        : pending && old?.approvalRequestId
        // Approvers must see what they approve, so an edit starts the workflow over.
        ? await this.approvals.restart(tx, saved, old.approvalRequestId, user, "Sửa phiếu phân ca", previous?.updatedAt)
        : await this.approvals.start(tx, saved, user, previous?.updatedAt);
      return { id: saved.id, needsApproval, notices, previous };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (outcome.needsApproval) {
      await this.approvals.dispatch(outcome.notices, user);
      return { id: outcome.id, from: config.from, recalc: null };
    }
    const ids = config.kind === "groups" ? options.employees.map(e => e.id) : employeeIds;
    if (old) { const prior = old.config as unknown as PlanConfig; ids.push(...(prior.kind === "groups" ? options.employees.map(e => e.id) : prior.rows.flatMap(r => r.employeeIds))); }
    if (outcome.previous) {
      const prior = outcome.previous.config as unknown as PlanConfig;
      ids.push(...(prior.kind === "groups" ? options.employees.map(e => e.id) : prior.rows.flatMap(r => r.employeeIds)));
    }
    const affectedFrom = outcome.previous && outcome.previous.from < db(from) ? outcome.previous.from.toISOString().slice(0, 10) : from;
    const previousEnd = outcome.previous?.to?.toISOString().slice(0, 10);
    const end = !until || (outcome.previous && !previousEnd) ? today : previousEnd && previousEnd > until ? previousEnd : until;
    const job = affectedFrom <= end && ids.length ? await this.recalc.request({ from: affectedFrom, to: end, employeeIds: [...new Set(ids)], reason: "schedule", requestedById: user.account?.employeeId ?? undefined }) : null;
    return { id: outcome.id, from: config.from, recalc: job };
  }
}
