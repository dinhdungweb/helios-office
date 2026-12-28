import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";

type Where = Prisma.AuditLogWhereInput;
const day = 86400000;
const zone = 7 * 3600000;
function invalid(): never {
  throw new BadRequestException("Điều kiện tìm kiếm email không hợp lệ.");
}
function start(input: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input)) invalid();
  const n = Date.parse(input + "T00:00:00Z");
  if (!Number.isFinite(n) || new Date(n).toISOString().slice(0, 10) !== input) invalid();
  return n;
}
function period(op: string, value: string, now: Date): Where {
  const today = Math.floor((now.getTime() + zone) / day) * day;
  const current = new Date(today);
  let low: number | undefined, high: number | undefined;
  if (op === "minute") {
    if (!/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(value)) invalid();
    start(value.slice(0, 10));
    low = Date.parse(value + ":00Z");
    high = low + 60000;
  } else if (["eq", "before", "after", "range"].includes(op)) {
    if (value.split("/").length !== (op === "range" ? 2 : 1)) invalid();
    const [a, b] = value.split("/");
    const first = start(a);
    if (op !== "before") low = first + (op === "after" ? day : 0);
    if (op !== "after") high = op === "before" ? first : (op === "range" ? start(b) : first) + day;
    if (low !== undefined && high !== undefined && high <= low) invalid();
  } else if (op === "past") high = today;
  else if (op === "future") low = today + day;
  else if (op === "today" || op === "sameDay") {
    low = today;
    high = today + day;
  } else {
    const match = /^(week|month|year)(-1|0|1)$/.exec(op);
    if (!match) invalid();
    const delta = Number(match[2]);
    const y = current.getUTCFullYear(),
      m = current.getUTCMonth();
    if (match[1] === "week") {
      low = today + day * (delta * 7 - ((current.getUTCDay() + 6) % 7));
      high = low + day * 7;
    } else if (match[1] === "month") {
      low = Date.UTC(y, m + delta, 1);
      high = Date.UTC(y, m + delta + 1, 1);
    } else {
      low = Date.UTC(y + delta, 0, 1);
      high = Date.UTC(y + delta + 1, 0, 1);
    }
  }
  return {
    createdAt: {
      ...(low !== undefined ? { gte: new Date(low - zone) } : {}),
      ...(high !== undefined ? { lt: new Date(high - zone) } : {}),
    },
  };
}

function text(field: string, value: string, contains = false): Where {
  return {
    afterValue: { path: [field], mode: "insensitive", ...(contains ? { string_contains: value } : { equals: value }) },
  };
}
function rule(input: unknown, now: Date): Where {
  if (!input || typeof input !== "object") invalid();
  const { field, op, value } = input as Record<string, unknown>;
  if (typeof field !== "string" || typeof op !== "string" || typeof value !== "string" || value.length > 500) invalid();
  if (field === "date" || field === "today") return period(op, value, now);
  if (field === "count" && op === "eq" && /^\d{1,6}$/.test(value))
    return { afterValue: { path: ["resends"], equals: Number(value) } };
  if (!["by", "status", "type", "subject"].includes(field)) invalid();
  if (op === "empty" || op === "filled") {
    if (field === "status" || field === "type") return op === "empty" ? { id: { in: [] } } : {};
    const empty: Where = { OR: [text(field, ""), { afterValue: { path: [field], equals: Prisma.AnyNull } }] };
    return op === "empty" ? empty : { NOT: empty };
  }
  if (!["eq", "not"].includes(op) && !(field === "subject" && ["contains", "excludes"].includes(op))) invalid();
  const parts = value.split("\n");
  if (parts.length > 20 || parts.some((p) => !p.trim())) invalid();
  const match: Where = {
    OR: parts.map((v): Where => {
      if (field === "status") {
        if (!["sent", "failed"].includes(v)) invalid();
        return { action: "mail." + v };
      }
      if (field === "type") {
        if (!["Hệ thống", "Cá nhân", "Helios Office"].includes(v)) invalid();
        // Earlier deliveries only recorded provider. These were all sent via centrally managed senders.
        return v === "Hệ thống"
          ? { OR: [text("accountType", v), { afterValue: { path: ["accountType"], equals: Prisma.AnyNull } }] }
          : text("accountType", v);
      }
      return text(field, v, op === "contains" || op === "excludes");
    }),
  };
  if (op !== "not" && op !== "excludes") return match;
  if (field === "status" || (field === "type" && parts.includes("Hệ thống"))) return { NOT: match };
  // PostgreSQL NOT on a missing JSON path is still NULL. Match the fallback shown by the table.
  const path = field === "type" ? "accountType" : field;
  return { OR: [{ NOT: match }, { afterValue: { path: [path], equals: Prisma.AnyNull } }] };
}

export function historySearch(raw: unknown, now = new Date()) {
  if (raw === undefined || raw === "") return { where: {} as Where, sort: "date", asc: false };
  if (typeof raw !== "string" || raw.length > 4000) invalid();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    invalid();
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) invalid();
  const { q = "", groups = [], sort = "date", asc = false } = data;
  if (
    typeof q !== "string" ||
    q.length > 200 ||
    !Array.isArray(groups) ||
    groups.length > 8 ||
    !["date", "status", "subject", "by", "type"].includes(sort) ||
    typeof asc !== "boolean"
  )
    invalid();
  const clauses: Where[] = [];
  if (q.trim())
    clauses.push({ OR: ["subject", "to", "preview", "from", "fromName", "by"].map((f) => text(f, q.trim(), true)) });
  if (groups.length)
    clauses.push({
      OR: groups.map((g: unknown) => {
        if (!Array.isArray(g) || !g.length || g.length > 10) invalid();
        return { AND: g.map((c) => rule(c, now)) };
      }),
    });
  return { where: clauses.length ? { AND: clauses } : {}, sort, asc };
}

type Delivery = {
  id: string;
  createdAt: Date;
  action: string;
  afterValue: Prisma.JsonValue;
  actorAccountId: string | null;
};
const selection = { id: true, createdAt: true, action: true, afterValue: true, actorAccountId: true } as const;
export async function historyPage(
  db: Prisma.TransactionClient,
  where: Where,
  page: number,
  sort: string,
  asc: boolean,
) {
  const skip = 50 * Math.max(0, page - 1),
    direction = asc ? "asc" : "desc";
  if (sort === "date" || sort === "status") {
    const orderBy: Prisma.AuditLogOrderByWithRelationInput[] =
      sort === "status" ? [{ action: direction }, { createdAt: "desc" }] : [{ createdAt: direction }];
    return db.auditLog.findMany({ where, orderBy: [...orderBy, { id: "desc" }], take: 50, skip, select: selection });
  }
  // Prisma cannot order by a JSON subfield. Keep the existing validated predicates
  // and pass only matching IDs, as a single bound array, before applying LIMIT.
  const ids = (await db.auditLog.findMany({ where, select: { id: true } })).map((r) => r.id);
  if (!ids.length) return [];
  const order =
    sort === "type"
      ? Prisma.sql`COALESCE("afterValue"->>'accountType','Hệ thống')`
      : sort === "by"
        ? Prisma.sql`"afterValue"->>'by'`
        : Prisma.sql`"afterValue"->>'subject'`;
  return db.$queryRaw<Delivery[]>`
    SELECT id,"createdAt",action,"afterValue","actorAccountId" FROM "AuditLog"
    WHERE "entityType"='MailDelivery' AND id=ANY(${ids}::text[])
    ORDER BY lower(${order}) ${asc ? Prisma.sql`ASC` : Prisma.sql`DESC`} NULLS LAST, "createdAt" DESC, id DESC
    LIMIT 50 OFFSET ${skip}`;
}

export async function earlierDeliveries(db: Prisma.TransactionClient, logs: Delivery[]) {
  const map = new Map<string, { date: Date; reason: string }[]>();
  const ids = logs.filter((l) => Number((l.afterValue as Prisma.JsonObject | null)?.resends) > 0).map((l) => l.id);
  if (!ids.length) return map;
  // Link only a known retry chain. Never use a subject or recipient as a key.
  const rows = await db.$queryRaw<{ id: string; date: Date; reason: string }[]>`
    SELECT l.id, p."createdAt" AS date, p."afterValue"->>'reason' AS reason
    FROM "AuditLog" l JOIN "AuditLog" p ON p."entityType"='MailDelivery' AND p.action='mail.failed'
      AND p."entityId"=l."entityId" AND p."actorAccountId" IS NOT DISTINCT FROM l."actorAccountId"
      AND p."createdAt"<l."createdAt"
    WHERE l.id=ANY(${ids}::text[]) AND l."entityType"='MailDelivery' AND
    ( (l."afterValue"->>'firstFailure' IS NOT NULL
       AND p."afterValue"->>'from'=l."afterValue"->>'from'
       AND COALESCE(p."afterValue"->>'firstFailure', (extract(epoch from p."createdAt")*1000)::bigint::text)=l."afterValue"->>'firstFailure'
       AND EXISTS (SELECT 1 FROM "AuditLog" m WHERE m."entityType"='MailRetry' AND m."entityId"=p.id AND m.action='mail.resend.automatic'))
      OR (p."afterValue"->>'queueId'=l."afterValue"->>'queueId' AND p."afterValue"->>'queueTime'=l."afterValue"->>'queueTime'))
    ORDER BY p."createdAt" DESC`;
  for (const { id, date, reason } of rows) {
    const list = map.get(id) ?? [];
    list.push({ date, reason });
    map.set(id, list);
  }
  return map;
}
