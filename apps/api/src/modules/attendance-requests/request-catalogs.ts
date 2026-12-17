import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { policyMonth, windowOf } from "../leave/leave-policy-engine";
import { absencePeriod } from "./absence-reasons";
import { readRequestRules } from "./request-rules";
import { addDays } from "../attendance/engine/zoned-time";
import { dbDate, timeZoneOf, todayIn, type Tx } from "./request-day";

// LV-40: the small lists of Đơn từ → Cài đặt chung. Each is one AdminSetting; until someone saves it,
// the list 1Office starts with applies.
export const catalogKinds = ["checkin", "trip", "transport", "fee", "label"] as const;
export type CatalogKind = (typeof catalogKinds)[number];
export const catalogPeriods = { checkin: ["day", "week", "month"], trip: ["week", "month", "year"] } as const;
export type CatalogPeriod = "day" | "week" | "month" | "year";

export type CatalogItem = {
  id: string;
  name: string;
  active: boolean;
  version: number;
  createdAt: string | null;
  createdById: string | null;
  updatedAt: string | null;
  updatedById: string | null;
  // checkin: what the timesheet template reads as the reason of a punch.
  code?: "NO_FINGER" | "FAIL_MACHINE" | "MISSION";
  // checkin, trip. maximum null = no limit; an empty list applies to everybody.
  maximum?: number | null;
  period?: CatalogPeriod;
  departmentIds?: string[];
  positionIds?: string[];
  accountIds?: string[];
  contractTypeIds?: string[];
  description?: string;
  fined?: boolean;
  requiredPunches?: boolean;
  skipUnassigned?: boolean;
  // fee: what the form fills in, in VND.
  amount?: number | null;
  color?: string;
};
export const catalogTargets = ["departmentIds", "positionIds", "accountIds", "contractTypeIds"] as const;

export const catalogKey = (kind: CatalogKind) => `requests.catalog.${kind}`;

const start = (id: string, name: string, rest: Partial<CatalogItem> = {}): CatalogItem =>
  ({ id, name, active: true, version: 1, createdAt: null, createdById: null, updatedAt: null, updatedById: null, ...rest });
const everyone = { maximum: null, departmentIds: [], positionIds: [], accountIds: [], contractTypeIds: [], description: "" };
const checkin = { ...everyone, period: "day" as const, fined: false };
const defaults: Record<CatalogKind, CatalogItem[]> = {
  checkin: [
    start("checkin-no-finger", "Quên chốt vân tay", { ...checkin, code: "NO_FINGER" }),
    start("checkin-fail-machine", "Máy chấm công hỏng", { ...checkin, code: "FAIL_MACHINE" }),
    start("checkin-mission", "Lý do làm việc ngoài, công tác", { ...checkin, code: "MISSION" }),
    start("checkin-other", "Lý do khác", checkin)
  ],
  trip: [start("trip-company", "Đi việc công ty", { ...everyone, period: "week", requiredPunches: true, skipUnassigned: false })],
  transport: ["Máy bay", "Xe máy", "Xe khách", "Tàu hỏa", "Tàu thủy"].map((name, index) => start(`transport-${index + 1}`, name)),
  fee: ["Tiền ăn", "Khách sạn", "Điện thoại", "Phụ cấp lưu trú (phụ cấp đi đường)", "Tiền vé tàu, xe, máy bay", "Tiền khoán công tác phí"]
    .map((name, index) => start(`fee-${index + 1}`, name, { amount: null })),
  label: []
};

export async function readCatalog(db: Pick<Prisma.TransactionClient, "adminSetting">, kind: CatalogKind): Promise<CatalogItem[]> {
  const row = await db.adminSetting.findUnique({ where: { key: catalogKey(kind) }, select: { payload: true } });
  return Array.isArray(row?.payload) ? row.payload as unknown as CatalogItem[] : defaults[kind];
}

type Person = { departmentId: string; positionId: string | null; userAccountId: string | null; contractTypeIds: string[] };
// Someone named in "Người áp dụng" always has the reason; the other lists must all match.
export function appliesToPerson(person: Person, item: CatalogItem) {
  const { departmentIds = [], positionIds = [], accountIds = [], contractTypeIds = [] } = item;
  if (person.userAccountId && accountIds.includes(person.userAccountId)) return true;
  if (!departmentIds.length && !positionIds.length && !contractTypeIds.length) return !accountIds.length;
  return (!departmentIds.length || departmentIds.includes(person.departmentId)) &&
    (!positionIds.length || (person.positionId !== null && positionIds.includes(person.positionId))) &&
    (!contractTypeIds.length || person.contractTypeIds.some((id) => contractTypeIds.includes(id)));
}

export async function catalogChoices(tx: Tx, kind: "checkin" | "trip", employeeId: string): Promise<CatalogItem[]> {
  const items = (await readCatalog(tx, kind)).filter(({ active }) => active);
  if (!items.some((item) => catalogTargets.some((key) => item[key]?.length))) return items;
  const today = dbDate(todayIn(await timeZoneOf(tx)));
  const person = await tx.employee.findUnique({
    where: { id: employeeId },
    select: {
      departmentId: true, positionId: true, userAccountId: true,
      contracts: {
        where: { status: "active", startDate: { lt: dbDate(addDays(today.toISOString().slice(0, 10), 1)) }, OR: [{ endDate: null }, { endDate: { gte: today } }] },
        select: { contractTypeId: true }
      }
    }
  });
  if (!person) return [];
  const contractTypeIds = person.contracts.flatMap(({ contractTypeId }) => contractTypeId ? [contractTypeId] : []);
  return items.filter((item) => appliesToPerson({ ...person, contractTypeIds }, item));
}

// The chosen reason by id, or by name for callers that only send the text.
export function chosenItem(choices: CatalogItem[], id: string | undefined, name: string | undefined) {
  const text = name?.trim().toLocaleLowerCase("vi");
  return id ? choices.find((item) => item.id === id) : text ? choices.find((item) => item.name.toLocaleLowerCase("vi") === text) : undefined;
}

// First day of the period and the day after it.
export async function catalogPeriod(tx: Tx, kind: "checkin" | "trip", date: string, period: CatalogPeriod = "month"): Promise<[string, string]> {
  if (period === "day") return [date, addDays(date, 1)];
  if (kind === "checkin" && period === "month" && !(await readRequestRules(tx)).checkinNaturalMonth) {
    const settings = await tx.leavePolicySettings.findUnique({ where: { id: "default" }, select: { monthlyStartDay: true } });
    const config = { monthlyStartDay: settings?.monthlyStartDay ?? 1, policies: [] };
    const { start: from, end } = windowOf(config, policyMonth(config, date));
    return [from, addDays(end, 1)];
  }
  const [from, until] = absencePeriod(date, period);
  return [from, until];
}

// A check-in/out request counts each punch it asks for; a business trip counts once, on its first day.
export function catalogUses(kind: "checkin" | "trip", payload: unknown, id: string) {
  const saved = payload as { reasonId?: string; tripReasonId?: string; checkIn?: string | null; checkOut?: string | null } | null;
  if (kind === "trip") return Number(saved?.tripReasonId === id);
  return saved?.reasonId === id ? Number(Boolean(saved.checkIn)) + Number(Boolean(saved.checkOut)) : 0;
}

const unitName = { day: "ngày", week: "tuần", month: "tháng", year: "năm" };
export async function assertCatalogLimit(tx: Tx, kind: "checkin" | "trip", employeeId: string, item: CatalogItem, date: string, uses: number, ignore?: string) {
  if (!item.maximum) return;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${kind}-limit:${employeeId}`}, 0))`;
  const [from, until] = await catalogPeriod(tx, kind, date, item.period);
  const existing = await tx.request.findMany({
    where: {
      requesterId: employeeId, type: kind === "trip" ? "business_trip" : "checkin_out", status: { in: ["pending", "approved"] },
      ...(ignore ? { id: { not: ignore } } : {}), fromDate: { gte: dbDate(from), lt: dbDate(until) }
    },
    select: { payload: true }
  });
  const used = existing.reduce((sum, { payload }) => sum + catalogUses(kind, payload, item.id), 0);
  if (used + uses > item.maximum) {
    throw new BadRequestException(`Lý do “${item.name}” chỉ được dùng tối đa ${item.maximum} lần / ${unitName[item.period ?? "month"]}, kỳ này đã dùng ${used} lần.`);
  }
}
