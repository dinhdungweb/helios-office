import { Prisma } from "@prisma/client";

type Where = Prisma.AuditLogWhereInput;
const empty: Where = { id: { in: [] } };
const record = (v: unknown): Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

function condition(raw: unknown, now: Date): Where {
  const { field, op, value } = record(raw);
  if (typeof value !== "string" || value.length > 200 || !value.trim()) return empty;
  if ((field === "status" || field === "provider") && value.includes("\n")) {
    const values = value.split("\n");
    if (values.length > 10) return empty;
    return { OR: values.map((item) => condition({ field, value: item }, now)) };
  }
  if (field === "date") {
    const day = value === "today" ? new Date(now.getTime() + 7 * 3600000).toISOString().slice(0, 10) : value;
    const start = new Date(day + "T00:00:00+07:00");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(start.getTime())) return empty;
    const end = new Date(start.getTime() + 86400000);
    if (op === "before") return { createdAt: { lt: start } };
    if (op === "after") return { createdAt: { gte: end } };
    return { createdAt: { gte: start, lt: end } };
  }
  if (field === "status") return value === "sent" || value === "failed" ? { action: "mail." + value } : empty;
  if (field !== "by" && field !== "provider" && field !== "subject") return empty;
  return {
    afterValue: {
      path: [field],
      ...(op === "contains" ? { string_contains: value } : { equals: value }),
      mode: "insensitive",
    },
  };
}

// Preferences are untrusted JSON. Limit the query size and only allow public log fields.
export function mailHistoryTab(value: unknown, id: string, now = new Date()): Where {
  if (!Array.isArray(value)) return empty;
  const tab = record(value.slice(0, 50).find((t) => record(t).id === id));
  const groups = tab.groups;
  if (!Array.isArray(groups) || groups.length > 8) return empty;
  const clauses: Where[] = [];
  if (tab.base === "sent" || tab.base === "failed") clauses.push({ action: "mail." + tab.base });
  const or: Where[] = [];
  for (const group of groups) {
    if (!Array.isArray(group) || group.length > 10) return empty;
    if (group.length) or.push({ AND: group.map((r) => condition(r, now)) });
  }
  if (or.length) clauses.push({ OR: or });
  return { AND: clauses };
}
