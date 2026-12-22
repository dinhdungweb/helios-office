import { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";

type Entry = {
  id: string;
  date: string;
  category: string;
  amount: number;
  note: string;
};
const categories = new Set([
  "annual",
  "carryover",
  "seniority",
  "advance",
  "used",
]);

// Only expose fields from the manual leave form. Audit snapshots also contain
// employee identifiers, internal postings and timestamps.
function snapshot(value: Prisma.JsonValue) {
  const entries = new Map<string, Entry>();
  if (!Array.isArray(value)) return entries;
  for (const row of value) {
    if (!row || typeof row !== "object" || Array.isArray(row)) continue;
    const { id, effectiveDate, category, amount, note } = row;
    if (
      typeof id !== "string" ||
      typeof effectiveDate !== "string" ||
      !/^\d{4}-\d\d-\d\d(?:T|$)/.test(effectiveDate) ||
      typeof category !== "string" ||
      !categories.has(category) ||
      (typeof amount !== "number" && typeof amount !== "string") ||
      !Number.isFinite(Number(amount))
    )
      continue;
    entries.set(id, {
      id,
      date: effectiveDate.slice(0, 10),
      category,
      amount: Number(amount),
      note: typeof note === "string" ? note : "",
    });
  }
  return entries;
}

type Change = {
  category: string;
  date: string;
  field: "amount" | "note";
  before: string | number | null;
  after: string | number | null;
};

function changes(
  before: Map<string, Entry>,
  after: Map<string, Entry>,
  removed: Set<string>,
) {
  const result: Change[] = [];
  const compare = (row: Entry, old?: Entry, next?: Entry) => {
    for (const field of ["amount", "note"] as const) {
      const a = old?.[field] === "" ? null : (old?.[field] ?? null);
      const b = next?.[field] === "" ? null : (next?.[field] ?? null);
      if (a !== b)
        result.push({
          category: row.category,
          date: row.date,
          field,
          before: a,
          after: b,
        });
    }
  };
  for (const old of before.values()) {
    const next = after.get(old.id);
    if (!next) {
      if (removed.has(old.id)) compare(old, old);
    } else if (old.category !== next.category || old.date !== next.date) {
      compare(old, old);
      compare(next, undefined, next);
    } else compare(next, old, next);
  }
  for (const row of after.values())
    if (!before.has(row.id)) compare(row, undefined, row);
  return result;
}

export async function leaveEditHistory(
  db: PrismaService,
  employeeId: string,
  page: number,
) {
  const size = 20;
  const logs = await db.auditLog.findMany({
    where: {
      source: "domain",
      entityType: "Employee",
      entityId: employeeId,
      action: "leave_report.edit",
    },
    select: {
      id: true,
      createdAt: true,
      beforeValue: true,
      afterValue: true,
      actorAccount: { select: { displayName: true } },
      employee: { select: { fullName: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * size,
    take: size + 1,
  });
  const items = logs.slice(0, size).map((log) => ({
    id: log.id,
    createdAt: log.createdAt,
    actor: log.employee?.fullName || log.actorAccount?.displayName || "--",
    before: snapshot(log.beforeValue),
    after: snapshot(log.afterValue),
  }));
  // Imports log only the rows that were merged. Absence in afterValue is
  // not a removal. A soft-deleted row belongs to the last edit that saw it,
  // even when the actual removal appears on a different history page.
  const omitted = new Set(
    items.flatMap((item) =>
      [...item.before.keys()].filter((id) => !item.after.has(id)),
    ),
  );
  const removals = omitted.size
    ? await db.$queryRaw<{ id: string; edit: string }[]>`
    SELECT m.id, (
      SELECT a.id FROM "AuditLog" a
      WHERE a."entityType" = 'Employee' AND a."entityId" = m."employeeId"
        AND a.action = 'leave_report.edit' AND a.source = 'domain'
        AND a."beforeValue" @> jsonb_build_array(jsonb_build_object('id', m.id))
      ORDER BY a."createdAt" DESC, a.id DESC LIMIT 1
    ) AS edit
    FROM "LeaveManualEntry" m
    WHERE m."employeeId" = ${employeeId} AND m."deletedAt" IS NOT NULL
      AND m.id IN (${Prisma.join([...omitted])})
  `
    : [];
  return {
    items: items.map(({ id, createdAt, actor, before, after }) => ({
      id,
      createdAt,
      actor,
      changes: changes(
        before,
        after,
        new Set(removals.filter((r) => r.edit === id).map((r) => r.id)),
      ),
    })),
    hasMore: logs.length > size,
  };
}
