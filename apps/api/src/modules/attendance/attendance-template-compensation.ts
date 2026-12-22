import { applyExpiry } from "../leave/compensation-rules";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { OvertimeCompensationPolicy } from "../attendance-requests/overtime-compensation.service";
import { addDays, localDate } from "./engine/zoned-time";

type Movement = {
  expiry?: string;
  date: string;
  field: string;
  minutes: number;
  manual?: boolean;
  note?: string;
  imported?: boolean;
};
export type CompensationHistoryEntry = Movement & {
  reasonCode?: string;
  actorId: string | null;
  createdAt: Date;
};
type Entry = {
  actorId?: string | null;
  amount: unknown;
  kind?: string;
  category?: string | null;
  reason?: string | null;
  compensatoryExpiry?: string | null;
  compensatoryMinutes?: unknown;
  field: string;
  effectiveDate: Date | null;
  createdAt: Date;
  requestId: string | null;
};
type Source = {
  type: string;
  status: string;
  payload: unknown;
  overtimeCreditSource: { minutesByDate: unknown } | null;
};

// Reduce each request once, after cancellations and recalculations. A ledger
// entry is in hundredths of a day. Its approved request retains exact minutes.
export function compensationMovements(
  year: number,
  entries: Entry[],
  sources: Map<string, Source>,
  minutesPerDay: number,
  zone: string,
  carryOverExpiresAt?: Date | null,
  history?: CompensationHistoryEntry[],
) {
  const movements: Movement[] = [];
  // Capture the original dated movements, not synthetic carry and expiry
  // rows generated for reporting. Never add author metadata to calculations.
  const record = (source: Entry, movement: Movement) => {
    movements.push(movement);
    if (history && movement.field !== "carriedOver" && movement.field !== "expired") {
      const requestType = source.requestId ? sources.get(source.requestId)?.type : undefined;
      const reasonCode = movement.manual
        ? source.category?.replace(/^compensation:/, "") || "manual"
        : requestType && movement.field === "used" ? "compensatory" : requestType;
      history.push({ ...movement, reasonCode, createdAt: source.createdAt, actorId: source.actorId ?? null });
    }
  };
  const grouped = new Map<string, Entry[]>();
  for (const entry of entries) {
    if (entry.field === "pending") continue;
    if (entry.requestId && (entry.field === "adjusted" || entry.field === "used")) {
      const key = entry.requestId + ":" + entry.field;
      const rows = grouped.get(key) ?? [];
      rows.push(entry);
      grouped.set(key, rows);
      continue;
    }
    // The final usable day is inclusive. A delayed expiry job must not move
    // an April debit into the month when the job happened to run.
    const date =
      entry.effectiveDate?.toISOString().slice(0, 10) ??
      (entry.field === "expired" && carryOverExpiresAt
        ? addDays(carryOverExpiresAt.toISOString().slice(0, 10), 1)
        : localDate(entry.createdAt.getTime(), zone));
    const imported = entry.kind === "compensation_import" || entry.kind === "compensation_opening";
    record(entry, {
      date: entry.field === "carriedOver" ? year + "-01-01" : date,
      field: entry.kind === "compensation_opening" ? "opening" : entry.field,
      ...(entry.compensatoryExpiry ? { expiry: entry.compensatoryExpiry } : {}),
      minutes:
        entry.compensatoryMinutes == null ? Number(entry.amount) * minutesPerDay : Number(entry.compensatoryMinutes),
      ...(imported || entry.kind === "compensation_manual"
        ? { manual: !imported, imported, note: entry.reason ?? "" }
        : {}),
    });
  }
  for (const rows of grouped.values()) {
    const first = rows[0],
      request = sources.get(first.requestId!);
    const units = Math.round(rows.reduce((sum, row) => sum + Number(row.amount), 0) * 100) / 100;
    if (!units || !request || request.status !== "approved") continue;
    const payload = (request.payload ?? {}) as {
      date?: string;
      minutes?: number;
      days?: Movement[];
      ranges?: Array<Movement & { compensationMode?: string }>;
      windows?: Array<{ date: string; start: number; end: number }>;
      compensatory?: { minutesPerDay: number; ratio?: number; expiry?: string };
    };
    const minutes = request.overtimeCreditSource?.minutesByDate as Record<string, number> | undefined;
    const details =
      first.field === "used"
        ? payload.days
        : minutes
          ? Object.entries(minutes).map(([date, value]) => ({ date, minutes: value }))
          : request.type === "shift_extension"
            ? payload.windows?.map((window) => ({ date: window.date, minutes: window.end - window.start }))
            : (payload.ranges?.filter((row) => row.compensationMode !== "work") ??
              (payload.date && payload.minutes ? [{ date: payload.date, minutes: payload.minutes }] : []));
    const dated = details?.filter(
      (row) => row.date?.startsWith(year + "-") && Number.isFinite(row.minutes) && row.minutes > 0,
    );
    if (dated?.length) {
      for (const row of dated) {
        const policy = first.field === "adjusted" ? payload.compensatory : undefined;
        record(first, {
          date: row.date,
          field: first.field,
          minutes: row.minutes * (policy?.ratio ?? 1),
          ...(policy?.expiry ? { expiry: policy.expiry } : {}),
        });
      }
    } else {
      record(first, {
        date: first.effectiveDate?.toISOString().slice(0, 10) ?? localDate(first.createdAt.getTime(), zone),
        field: first.field,
        minutes: units * (payload.compensatory?.minutesPerDay ?? minutesPerDay),
      });
    }
  }
  return movements;
}

export function compensationPeriod(entries: Movement[], from: string, to: string, today: string) {
  let opening = 0,
    added = 0,
    used = 0,
    expired = 0,
    found = false;
  const hours = (n: number) => Math.round((n / 60) * 1e6) / 1e6;
  for (const { date, field, minutes } of entries) {
    if (date > to || date.slice(0, 4) < from.slice(0, 4)) continue;
    // A carried balance at January 1 is already part of December's closing
    // amount when one reporting cycle spans both years.
    if (field === "carriedOver" && date.slice(0, 4) > from.slice(0, 4)) continue;
    found = true;
    const debit = field === "used" || field === "expired";
    if (date < from || (date === from && (field === "carriedOver" || field === "opening")))
      opening += debit ? -minutes : minutes;
    // Trial 557: expired credit reduces REST, not USE.
    else if (field === "expired") expired += minutes;
    else if (field === "used") used += minutes;
    else added += minutes;
  }
  if (!found || from.slice(0, 7) > today.slice(0, 7))
    return { COMPENSATORY_BEGIN: null, COMPENSATORY_ADD: null, COMPENSATORY_USE: null, COMPENSATORY_REST: null };
  // Trial 556 publishes debits as negative hours. The ledger stores them as
  // positive usage, so subtract exactly once and avoid exposing negative zero.
  return {
    COMPENSATORY_BEGIN: hours(opening),
    COMPENSATORY_ADD: hours(added),
    COMPENSATORY_USE: used ? hours(-used) : 0,
    COMPENSATORY_REST: hours(opening + added - used - expired),
  };
}

export async function loadCompensation(
  prisma: Pick<PrismaService, "leaveBalance" | "request" | "employee">,
  ids: string[],
  policy: OvertimeCompensationPolicy,
  from: string,
  to: string,
  zone: string,
  history?: CompensationHistoryEntry[],
) {
  const balances = await prisma.leaveBalance.findMany({
    where: {
      employeeId: { in: ids },
      leaveTypeId: policy.leaveTypeId,
      year: { gte: policy.plan || history ? 2000 : Number(from.slice(0, 4)), lte: Number(to.slice(0, 4)) },
    },
    select: {
      employeeId: true,
      year: true,
      carryOverExpiresAt: true,
      transactions: {
        select: {
          actorId: !!history,
          category: !!history,
          field: true,
          amount: true,
          kind: true,
          reason: true,
          compensatoryMinutes: true,
          compensatoryExpiry: true,
          createdAt: true,
          requestId: true,
          effectiveDate: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  const requestIds = [
    ...new Set(
      balances.flatMap((row) => row.transactions.flatMap((item) => (item.requestId ? [item.requestId] : []))),
    ),
  ];
  const requests = requestIds.length
    ? await prisma.request.findMany({
        where: { id: { in: requestIds }, requesterId: { in: ids } },
        select: {
          id: true,
          requesterId: true,
          type: true,
          status: true,
          payload: true,
          overtimeCreditSource: { select: { minutesByDate: true } },
        },
      })
    : [];
  const result = new Map<string, Movement[]>();
  const byPerson = new Map<string, Map<string, Source>>();
  for (const row of requests) {
    const sources = byPerson.get(row.requesterId) ?? new Map<string, Source>();
    sources.set(row.id, row);
    byPerson.set(row.requesterId, sources);
  }
  for (const balance of balances) {
    const sources = byPerson.get(balance.employeeId) ?? new Map<string, Source>();
    const list = result.get(balance.employeeId) ?? [];
    list.push(
      ...compensationMovements(
        balance.year,
        balance.transactions,
        sources,
        policy.minutesPerDay,
        zone,
        balance.carryOverExpiresAt,
        history,
      ),
    );
    result.set(balance.employeeId, list);
  }
  if (policy.plan) {
    // Terms on credited lots are fixed at posting. Legacy credits never expired.
    for (const [id, rows] of result) result.set(id, applyExpiry(rows, undefined, from, to));
  }
  return result;
}
