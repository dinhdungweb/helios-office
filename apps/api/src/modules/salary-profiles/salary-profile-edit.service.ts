import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { isISO8601 } from "class-validator";
import type { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { grossSalaryCodes } from "../employee-fields/position-salary";
import { EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { writeWorkHistory } from "../work-history/work-history";
import { gradeColumns, gradeSnapshot, resolveSalaryGrade, type GradeBinding } from "./salary-grade-rules";
import type { EditSalaryProfilesDto } from "./salary-profile-edit.dto";
import { SalaryProfilesService, SALARY_PII } from "./salary-profiles.service";
import { addDays, covers, isReplaced, type TimelineRow } from "./salary-timeline";

type Period = TimelineRow & { sourceType: string };
const iso = (date: Date) => date.toISOString().slice(0, 10);
const day = (value: string) => new Date(value + "T00:00:00.000Z");

// Remove from the effective timeline without deleting the encrypted evidence.
// Only bridge adjacent periods. A gap (for example after leaving) stays a gap.
export function salaryRetirementPlan(periods: Period[], dto: EditSalaryProfilesDto) {
  const live = periods.filter(period => !isReplaced(period)).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  const versions = new Map(dto.expectedVersions.map(v => [v.id, v.effectiveTo]));
  const retiring = new Set(dto.retireIds);
  if (versions.size !== dto.expectedVersions.length || versions.size !== live.length ||
      live.some(period => versions.get(period.id) !== period.effectiveTo) ||
      dto.retireIds.some(id => !versions.has(id))) {
    throw new ConflictException("Lương và phụ cấp đã thay đổi. Vui lòng tải lại hồ sơ.");
  }
  const removed = live.filter(period => retiring.has(period.id));
  if (removed.some(period => !["manual", "migration"].includes(period.sourceType))) {
    throw new ForbiddenException("Hãy điều chỉnh khoản lương từ hợp đồng, phụ lục hoặc quyết định tại hồ sơ nguồn.");
  }
  const dates = new Set(live.filter(period => !retiring.has(period.id)).map(period => period.effectiveFrom));
  const replacements = new Set<string>();
  for (const group of dto.groups) {
    if (group.replacesId) {
      if (!retiring.has(group.replacesId) || replacements.has(group.replacesId)) {
        throw new BadRequestException("Nhóm lương được thay thế không hợp lệ.");
      }
      replacements.add(group.replacesId);
    }
    if (group.lines.some(line => !line.componentId || Array.isArray(line))) {
      throw new BadRequestException("Lương và phụ cấp chưa nhập.");
    }
    if (!isISO8601(group.effectiveFrom, { strict: true }) || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(group.effectiveFrom)) {
      throw new BadRequestException("Ngày áp dụng lương không hợp lệ.");
    }
    if (dates.has(group.effectiveFrom)) throw new BadRequestException("Các nhóm lương không được trùng ngày áp dụng.");
    dates.add(group.effectiveFrom);
  }
  const changes = new Map<string, string | null>();
  let prior: Period | undefined;
  for (const period of live) {
    if (!retiring.has(period.id)) {
      prior = { ...period };
      continue;
    }
    const dayBefore = addDays(period.effectiveFrom, -1);
    changes.set(period.id, dayBefore);
    if (prior && prior.effectiveTo === dayBefore) {
      prior.effectiveTo = period.effectiveTo;
      changes.set(prior.id, prior.effectiveTo);
    }
  }
  return { changes, removed };
}

// A revision inside an existing span of pay must not fill a break in
// employment. Consecutive periods can still be merged when deleted together.
function salarySpanEnd(live: TimelineRow[], start: string) {
  let index = live.findIndex(row => covers(row, start));
  if (index < 0) return null;
  let end = live[index].effectiveTo;
  while (end && index + 1 < live.length && addDays(end, 1) === live[index + 1].effectiveFrom) {
    end = live[++index].effectiveTo;
  }
  return end;
}

@Injectable()
export class SalaryProfileEditService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly salaries: SalaryProfilesService,
    private readonly scope: DataScopeService,
    private readonly audit: AuditService,
    private readonly pii: PiiCipherService
  ) {}

  // HR-04 edits remove a declaration, not its payable amount. Materialise the
  // most recent prior value of each removed item in this PY-07 snapshot. A
  // user-entered zero is present, so it always wins. Other writers are unchanged.
  private async carryRemovedItems(
    tx: Prisma.TransactionClient, employeeId: string, group: EditSalaryProfilesDto["groups"][number],
    former: { id: string; componentId: string }[]
  ) {
    // A changed selection is a replacement, not a removal. Otherwise picking
    // another salary could accidentally pay both the old and new components.
    const removed = former.filter(line => group.removedLineIds?.includes(line.id));
    if (removed.length !== (group.removedLineIds?.length ?? 0)) {
      throw new ConflictException("Khoản lương đã thay đổi. Vui lòng tải lại hồ sơ.");
    }
    const missing = new Set(removed.map(line => line.componentId));
    for (const line of group.lines) missing.delete(line.componentId);
    const inherited: GradeBinding[] = [];
    if (!missing.size) return { lines: group.lines, inherited };
    const prior = await tx.salaryProfile.findMany({
      where: { employeeId, effectiveFrom: { lt: day(group.effectiveFrom) } },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: {
        effectiveFrom: true, effectiveTo: true,
        lines: {
          where: {
            componentId: { in: [...missing] },
            // Selecting a grade replaces the declared gross, even if the
            // previous gross used CB rather than the default basic code.
            ...(group.lines.some(line => line.gradeId) && {
              NOT: { component: { kind: "salary", code: { in: grossSalaryCodes, mode: "insensitive" } } }
            })
          },
          select: { componentId: true, amount: true, ...gradeColumns }
        }
      }
    });
    const lines = [...group.lines];
    for (const period of prior) {
      if (period.effectiveTo && period.effectiveTo < period.effectiveFrom) continue;
      const selected = period.lines.filter(line => missing.has(line.componentId));
      for (const line of selected) {
        lines.push({ componentId: line.componentId, amount: this.pii.decryptAmount(line.amount, SALARY_PII.lineAmount) });
        const snapshot = gradeSnapshot(line);
        if (snapshot) inherited.push({ componentId: line.componentId, snapshot });
        missing.delete(line.componentId);
      }
      if (!missing.size) break;
    }
    if (lines.length > 30) throw new BadRequestException("Tối đa 30 khoản, gồm cả khoản áp dụng từ kỳ trước.");
    return { lines, inherited };
  }

  async edit(user: AuthenticatedUser, employeeId: string, dto: EditSalaryProfilesDto) {
    if (!dto.groups.length && !dto.retireIds.length) throw new BadRequestException("Chưa có thay đổi lương.");
    const actorId = user.account?.employeeId ?? null;
    return this.prisma.$transaction(async tx => {
      // Serialize profile edits even for an employee with no salary yet. Scope
      // checks run after the lock in case HR transferred this employee.
      const [employee] = await tx.$queryRaw<Array<{ id: string; endDate: Date | null; positionId: string | null; salaryForm: string | null }>>`
        SELECT "id", "endDate", "positionId", "profileData"->>'salaryForm' AS "salaryForm" FROM "Employee" WHERE "id" = ${employeeId} FOR UPDATE
      `;
      if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
      await this.scope.assertEmployeeInScope(await this.scope.resolve(user, EMPLOYEE_MANAGE_KEYS), employeeId);
      if (!(await this.salaries.access(user, employeeId)).canManage) {
        throw new ForbiddenException("Không có quyền sửa lương trong phạm vi này.");
      }
      if (await tx.employeeTermination.findFirst({ where: { employeeId, cancelledAt: null, completedAt: null }, select: { id: true } })) {
        throw new ConflictException("Hồ sơ đang có lịch nghỉ việc. Hãy xử lý lịch này trước khi sửa lương.");
      }
      const rows = await tx.salaryProfile.findMany({
        where: { employeeId }, select: {
          id: true, effectiveFrom: true, effectiveTo: true, sourceType: true, lines: { select: { id: true, componentId: true, amount: true, ...gradeColumns } }
        }
      });
      const timeline = rows.map(row => ({
        ...row, effectiveFrom: iso(row.effectiveFrom), effectiveTo: row.effectiveTo && iso(row.effectiveTo)
      }));
      const { changes, removed } = salaryRetirementPlan(timeline, dto);
      const live = timeline.filter(row => !isReplaced(row)).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
      const end = employee.endDate && iso(employee.endDate);
      if (end && dto.groups.some(group => group.effectiveFrom > end)) {
        throw new BadRequestException("Ngày áp dụng lương vượt quá ngày nghỉ việc.");
      }
      for (const [id, until] of changes) {
        await tx.salaryProfile.update({ where: { id, employeeId }, data: { effectiveTo: until && day(until) } });
      }
      for (const period of removed) {
        if (dto.groups.some(group => group.effectiveFrom === period.effectiveFrom)) continue;
        await writeWorkHistory(tx, {
          employeeId, kind: "salary_change", effectiveDate: period.effectiveFrom, title: "Gỡ mức lương và phụ cấp",
          sourceType: "salary_profile", sourceId: period.id, before: { salaryProfileId: period.id }, createdById: actorId
        });
      }
      const added: string[] = [];
      for (const group of [...dto.groups].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))) {
        const previous = rows.find(row => row.id === group.replacesId);
        const chosen = await resolveSalaryGrade(tx, this.pii, employee, group, previous);
        const { lines, inherited } = await this.carryRemovedItems(tx, employeeId, group, previous?.lines ?? []);
        const inserted = await this.salaries.insert(tx, employeeId, { ...group, lines, sourceType: "manual", createdById: actorId });
        // Only the scoped editor attaches a grade. The common insert path for
        // contracts, decisions and imports continues to ignore grade metadata.
        for (const { componentId, snapshot } of chosen ? [chosen, ...inherited] : inherited) {
          const { count } = await tx.salaryProfileLine.updateMany({
            where: { salaryProfileId: inserted.id, componentId }, data: snapshot
          });
          if (count !== 1) throw new ConflictException("Không thể xác định dòng lương ngạch.");
        }
        const spanEnd = salarySpanEnd(live, group.effectiveFrom);
        const limit = spanEnd && (!end || spanEnd < end) ? spanEnd : end;
        if (limit && (!inserted.effectiveTo || inserted.effectiveTo > limit)) {
          await tx.salaryProfile.update({ where: { id: inserted.id, employeeId }, data: { effectiveTo: day(limit) } });
        }
        added.push(inserted.id);
      }
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(), actorId, action: "salary_profile.edit", entityType: "Employee", entityId: employeeId,
          beforeValue: { retiredIds: dto.retireIds }, afterValue: { addedIds: added }
        }
      });
      return { added: added.length, retired: removed.length };
    });
  }
}
