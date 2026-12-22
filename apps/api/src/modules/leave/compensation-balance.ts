import type { Prisma } from "@prisma/client";
import { localDate } from "../attendance/engine/zoned-time";
import { loadCompensation } from "../attendance/attendance-template-compensation";
import { rulesFor } from "./compensation-rules";

// Use exact minutes for credit and expiry. The ledger's rounded day units remain
// authoritative for pending reservations until the corresponding request settles.
export async function compensationBalance(
  db: Prisma.TransactionClient,
  ids: string[],
  year: number,
  typeId?: string,
  date?: string,
) {
  if (!ids.length || !db.adminSetting?.findUnique) return;
  const { readOvertimePolicy } = await import("../attendance-requests/overtime-compensation.service");
  const policy = await readOvertimePolicy(db);
  if (!policy?.plan || (typeId && policy.leaveTypeId !== typeId)) return;
  const zone = "Asia/Ho_Chi_Minh";
  const today = localDate(Date.now(), zone);
  const start = year + "-01-01",
    end = year + "-12-31";
  const target = date ?? today;
  const at = target > end ? end : target < start ? start : target;
  const [entries, rules] = await Promise.all([
    loadCompensation(db, ids, policy, start, end, zone),
    rulesFor(db, ids, policy.plan),
  ]);
  return {
    typeId: policy.leaveTypeId,
    forEmployee(id: string, pending: number, allowAdvance = true) {
      const rule = rules.get(id);
      const minutes = (entries.get(id) ?? []).reduce((sum, row) => {
        // Future approved usage is already committed. Future credits cannot be borrowed.
        if (row.date > at && row.field !== "used") return sum;
        return sum + (row.field === "expired" || row.field === "used" ? -row.minutes : row.minutes);
      }, 0);
      const advance = rule?.advance && allowAdvance ? (rule.maxHours * 60) / policy.minutesPerDay : 0;
      const free = minutes + advance * policy.minutesPerDay - pending * policy.minutesPerDay;
      return {
        free,
        available: Math.floor((free * 100) / policy.minutesPerDay + 1e-7) / 100,
        advanceAvailable: Math.floor(advance * 100 + 1e-7) / 100,
      };
    },
  };
}
