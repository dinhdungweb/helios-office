import { BadRequestException } from "@nestjs/common";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { DEVICE_TYPE_LABELS } from "./device-settings";
import { addDays, localDate } from "./engine/zoned-time";
export type DeviceCondition = { relativeTo?: string; sign?: string; offset?: string; field: string; op: string; value?: string | string[]; to?: string };
export type DeviceFilter = DeviceCondition[][];
export const DEVICE_FILTER_FIELDS: Record<string, "text" | "set" | "number" | "date"> = { machineType: "set", createdById: "set", createdAt: "date", syncFromDate: "date", deviceName: "text", deviceId: "text", locationName: "text", storeCode: "text", ipAddress: "text", connection: "set", allowedPunches: "set", status: "set", logCount: "number", employeeCount: "number", employeeId: "set", employeeNames: "text", lastSyncAt: "date", today: "date" };
const OPS = { text: ["contains", "not_contains", "eq", "ne", "empty", "not_empty"], set: ["in", "not_in", "empty", "not_empty"], number: ["eq", "ne", "gt", "gte", "lt", "lte", "between", "empty", "not_empty"], date: ["eq", "before", "after", "between", "before_today", "is_today", "after_today", "eq_today", "prev_week", "this_week", "next_week", "prev_month", "this_month", "next_month", "prev_year", "this_year", "next_year", "none", "empty", "not_empty"] };
export function parseDeviceFilter(input?: string): DeviceFilter {
  if (!input) return [];
  let data: unknown;
  try { if (input.length > 24000) throw new Error(); data = JSON.parse(input); } catch { throw new BadRequestException("Bộ lọc máy chấm không hợp lệ."); }
  if (!Array.isArray(data) || data.length > 8) throw new BadRequestException("Tối đa 8 nhóm điều kiện.");
  for (const group of data) {
    if (!Array.isArray(group) || group.length > 12) throw new BadRequestException("Tối đa 12 điều kiện mỗi nhóm.");
    for (const c of group) {
      if (c?.field === "today" && c.relativeTo !== undefined) {
        if (!["createdAt", "syncFromDate", "lastSyncAt"].includes(c.relativeTo) ||
            !["eq","gte","lte","lt","gt"].includes(c.op) || !["+", "-"].includes(c.sign) ||
            typeof c.offset !== "string" || !/^\d{1,5}$/.test(c.offset)) {
          throw new BadRequestException("So sánh ngày hiện tại không hợp lệ.");
        }
        continue;
      }
      if (["before_today","after_today"].includes(c?.op) && c.value != null && (typeof c.value !== "string" || !/^\d{0,5}$/.test(c.value))) throw new BadRequestException("Số ngày không hợp lệ.");
      if (!c || typeof c !== "object" || typeof c.field !== "string" || !Object.hasOwn(DEVICE_FILTER_FIELDS, c.field) || typeof c.op !== "string" || !OPS[DEVICE_FILTER_FIELDS[c.field]].includes(c.op) || (c.value !== undefined && !(typeof c.value === "string" && c.value.length <= 400 || Array.isArray(c.value) && c.value.length <= 100 && c.value.every((v: unknown) => typeof v === "string" && v.length <= 200))) || (c.to !== undefined && (typeof c.to !== "string" || c.to.length > 400))) throw new BadRequestException("Điều kiện máy chấm không hợp lệ.");
    }
  }
  return data as DeviceFilter;
}
export async function deviceFilterFacts(prisma: PrismaService, ids: string[], scope?: ResolvedScope) {
  if (!ids.length) return new Map<string, { logs: number; people: number; employees: string[] }>();
  // Scope the aggregation itself so counts and employee filters see exactly the same logs as the names.
  let restriction = Prisma.empty;
  if (scope && scope.level !== "company") {
    const visible = [];
    if (scope.employeeIds.length) visible.push(Prisma.sql`"employeeId" IN (${Prisma.join(scope.employeeIds)})`);
    if (scope.departmentIds.length) visible.push(Prisma.sql`"employeeId" IN
      (SELECT "id" FROM "Employee" WHERE "departmentId" IN (${Prisma.join(scope.departmentIds)}))`);
    if (!visible.length) return new Map<string, { logs: number; people: number; employees: string[] }>();
    restriction = Prisma.sql`AND (${Prisma.join(visible, " OR ")})`;
  }
  const rows = await prisma.$queryRaw<Array<{ deviceId: string; logs: bigint; people: bigint; employees: string[] }>>(Prisma.sql`SELECT "deviceId", COUNT(*) AS logs, COUNT(DISTINCT "employeeId") AS people, ARRAY_AGG(DISTINCT "employeeId") AS employees FROM "AttendanceRawLog" WHERE "deviceId" IN (${Prisma.join(ids)}) ${restriction} GROUP BY "deviceId"`);
  return new Map(rows.map(r => [r.deviceId, { logs: Number(r.logs ?? 0), people: Number(r.people), employees: r.employees ?? [] }]));
}
const fold = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
const dateOnly = (v: unknown) => v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "").slice(0, 10);
export function dateRange(op: string, today: string): [string, string] | null {
  const date = new Date(`${today}T00:00:00Z`);
  const delta = op.startsWith("prev_") ? -1 : op.startsWith("next_") ? 1 : 0;
  if (op.endsWith("week")) { const start = addDays(today, -((date.getUTCDay() + 6) % 7) + delta * 7); return [start, addDays(start, 6)]; }
  if (op.endsWith("month")) { const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1)); const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)); return [dateOnly(start), dateOnly(end)]; }
  if (op.endsWith("year")) { const year = date.getUTCFullYear() + delta; return [`${year}-01-01`, `${year}-12-31`]; }
  return null;
}
function recordDate(raw: unknown, field: string) {
  if (field === "syncFromDate" || !raw) return dateOnly(raw);
  const instant = raw instanceof Date ? raw.getTime() : Date.parse(String(raw));
  return Number.isFinite(instant) ? localDate(instant, "Asia/Ho_Chi_Minh") : "";
}
// Trial PENDING/UPDATED is distinct from whether the device is enabled.
// Use the recorded upload time, never a live connectivity assertion.
export function deviceSyncState(lastSyncAt: unknown) {
  return lastSyncAt ? "synced" : "syncing";
}

export function matchesDeviceFilter(record: object, filter: DeviceFilter, employees: string[] = [], today = localDate(Date.now(), "Asia/Ho_Chi_Minh")) {
  const row = record as Record<string, unknown>;
  const groups = filter.filter(g => g.length);
  if (!groups.length) return true;
  return groups.some(group => group.every(c => {
    if (c.field === "today" && c.relativeTo) {
      const other = recordDate(row[c.relativeTo], c.relativeTo);
      if (!other) return false;
      const target = addDays(other, Number(c.offset) * (c.sign === "-" ? -1 : 1));
      return c.op === "gte" ? today >= target : c.op === "lte" ? today <= target :
        c.op === "gt" ? today > target : c.op === "lt" ? today < target : today === target;
    }
    const raw = c.field === "employeeId" ? employees : c.field === "today" ? today : c.field === "deviceName" ? DEVICE_TYPE_LABELS[String(row.machineType)] ?? row.deviceName : c.field === "connection" ? deviceSyncState(row.lastSyncAt) : row[c.field];
    if (c.op === "none") return true;
    if (c.op === "empty") return raw === null || raw === undefined || raw === "" || Array.isArray(raw) && !raw.length;
    if (c.op === "not_empty") return !(raw === null || raw === undefined || raw === "" || Array.isArray(raw) && !raw.length);
    const type = DEVICE_FILTER_FIELDS[c.field];
    if (type === "set") { const values = Array.isArray(c.value) ? c.value : c.value ? [c.value] : []; if (!values.length) return true; const found = (Array.isArray(raw) ? raw : [String(raw ?? "")]).some(v => values.includes(v)); return c.op === "not_in" ? !found : found; }
    const value = Array.isArray(c.value) ? c.value[0] : c.value ?? "";
    if (type === "date") { const d = recordDate(raw,c.field); if (!d) return false; const period = dateRange(c.op, today); if (period) return d >= period[0] && d <= period[1]; if (["is_today", "eq_today"].includes(c.op)) return d === today; if (c.op === "before_today") return d < addDays(today,-Number(value)); if (c.op === "after_today") return d > addDays(today,Number(value)); if (!value) return true; return c.op === "eq" ? d === value : c.op === "before" ? d < value : c.op === "after" ? d > value : d >= value && d <= (c.to || value); }
    if (!value) return true;
    if (type === "number") { const a = Number(raw); const b = Number(value); if (!Number.isFinite(a) || !Number.isFinite(b)) return false; return c.op === "eq" ? a === b : c.op === "ne" ? a !== b : c.op === "gt" ? a > b : c.op === "gte" ? a >= b : c.op === "lt" ? a < b : c.op === "lte" ? a <= b : a >= b && a <= Number(c.to || value); }
    const a = fold(raw); const b = fold(value); return c.op === "contains" ? a.includes(b) : c.op === "not_contains" ? !a.includes(b) : c.op === "eq" ? a === b : a !== b;
  }));
}
