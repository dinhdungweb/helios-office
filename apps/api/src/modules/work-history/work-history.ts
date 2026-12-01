import type { Prisma } from "@prisma/client";

// HR-18 (Phase 4 task 7, docs/design/employee-profile-contract.md §4.7): helpers that write the work
// history inside the caller's transaction. Pure enough to be used by any module (and by scripts)
// without wiring a service.

export type Ref = { id: string; name: string } | null;
export type Terms = { department: Ref; position: Ref; jobTitle: Ref; manager: Ref };
export type TermIds = { departmentId?: string | null; positionId?: string | null; jobTitleId?: string | null; managerId?: string | null };

export const WORK_HISTORY_KINDS = ["hire", "transfer", "promotion", "title_change", "manager_change", "salary_change", "contract", "decision", "termination", "manual"] as const;
export type WorkHistoryKind = (typeof WORK_HISTORY_KINDS)[number];

export type WorkHistoryEntry = {
  employeeId: string;
  kind: WorkHistoryKind;
  effectiveDate: string;
  title: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  sourceType: "profile" | "contract" | "appendix" | "decision" | "salary_profile" | "manual";
  sourceId?: string | null;
  note?: string | null;
  createdById?: string | null;
};

const json = (value: Record<string, unknown> | null | undefined) => (value ? (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue) : undefined);

export function writeWorkHistory(tx: Prisma.TransactionClient, entry: WorkHistoryEntry) {
  return tx.employeeWorkHistory.create({
    data: {
      employeeId: entry.employeeId,
      kind: entry.kind,
      effectiveDate: new Date(`${entry.effectiveDate}T00:00:00.000Z`),
      title: entry.title,
      before: json(entry.before),
      after: json(entry.after),
      sourceType: entry.sourceType,
      sourceId: entry.sourceId ?? null,
      note: entry.note ?? null,
      createdById: entry.createdById ?? null
    }
  });
}

// { id, name } of the department, position, title and manager the ids point to.
export async function termsOf(tx: Prisma.TransactionClient, ids: TermIds): Promise<Terms> {
  const [department, position, jobTitle, manager] = await Promise.all([
    ids.departmentId ? tx.department.findUnique({ where: { id: ids.departmentId }, select: { id: true, name: true } }) : null,
    ids.positionId ? tx.jobPosition.findUnique({ where: { id: ids.positionId }, select: { id: true, name: true } }) : null,
    ids.jobTitleId ? tx.jobTitle.findUnique({ where: { id: ids.jobTitleId }, select: { id: true, name: true } }) : null,
    ids.managerId ? tx.employee.findUnique({ where: { id: ids.managerId }, select: { id: true, fullName: true } }) : null
  ]);
  return { department, position, jobTitle, manager: manager ? { id: manager.id, name: manager.fullName } : null };
}

// What kind of change going from `before` to `after` is, and its title (null = nothing changed).
// A higher title rank is a promotion; a department or position change a transfer.
export function classifyChange(before: TermIds, after: TermIds, ranks: { before?: number | null; after?: number | null } = {}): { kind: WorkHistoryKind; title: string } | null {
  const changed = (key: keyof TermIds) => (after[key] ?? null) !== (before[key] ?? null);
  if (changed("jobTitleId") && ranks.before != null && ranks.after != null && ranks.after > ranks.before) return { kind: "promotion", title: "Thăng chức" };
  if (changed("departmentId")) return { kind: "transfer", title: "Điều chuyển phòng ban" };
  if (changed("positionId")) return { kind: "transfer", title: "Thay đổi vị trí công việc" };
  if (changed("jobTitleId")) return { kind: "title_change", title: "Thay đổi chức danh" };
  if (changed("managerId")) return { kind: "manager_change", title: "Thay đổi quản lý trực tiếp" };
  return null;
}

// Records a profile change of department / position / title / manager, if there is one.
export async function recordTermsChange(
  tx: Prisma.TransactionClient,
  employeeId: string,
  before: TermIds,
  after: TermIds,
  context: { effectiveDate: string; sourceType: WorkHistoryEntry["sourceType"]; sourceId?: string | null; createdById?: string | null; note?: string | null; title?: string; kind?: WorkHistoryKind }
) {
  const titles = before.jobTitleId !== after.jobTitleId && before.jobTitleId && after.jobTitleId ? await tx.jobTitle.findMany({ where: { id: { in: [before.jobTitleId, after.jobTitleId] } }, select: { id: true, rank: true } }) : [];
  const rank = (id?: string | null) => titles.find((item) => item.id === id)?.rank ?? null;
  const change = classifyChange(before, after, { before: rank(before.jobTitleId), after: rank(after.jobTitleId) });
  if (!change) return null;
  const [beforeTerms, afterTerms] = await Promise.all([termsOf(tx, before), termsOf(tx, after)]);
  return writeWorkHistory(tx, {
    employeeId,
    kind: context.kind ?? change.kind,
    title: context.title ?? change.title,
    effectiveDate: context.effectiveDate,
    before: beforeTerms,
    after: afterTerms,
    sourceType: context.sourceType,
    sourceId: context.sourceId,
    createdById: context.createdById,
    note: context.note
  });
}
