// CT-02 → CT-08 (Phase 4 task 5, docs/design/employee-profile-contract.md §4.5, §5.2): the date rules
// of labour contracts, pure so the edge days are easy to test. Days are "YYYY-MM-DD".

export type StoredStatus = "active" | "superseded" | "terminated";
// What people see (like 1Office: Chưa hiệu lực / Đang hiệu lực / Hết hiệu lực / Đã thanh lý).
export type ContractStatus = "not_started" | "active" | "expired" | "superseded" | "terminated";

export type ContractDates = { status: string; startDate: string; endDate: string | null; terminatedAt: string | null };

export const TERMINATION_REASONS = ["resignation", "new_contract", "termination_decision"] as const;

export function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// End of a contract of `months` months starting on `start`: the day before the same day `months`
// later (31/01 + 1 month → 28/02 or 29/02, the month's last day when the day does not exist).
export function suggestEndDate(start: string, months: number | null | undefined) {
  if (!months) return null;
  const [year, month, day] = start.split("-").map(Number);
  const targetMonthIndex = month - 1 + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const sameDay = new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay)));
  // Starting on the 1st (or any day that exists in the target month) ends the day before; a day that
  // does not exist (31/01 → February) ends on the target month's last day.
  return day > lastDay ? sameDay.toISOString().slice(0, 10) : addDays(sameDay.toISOString().slice(0, 10), -1);
}

// Last day the contract applies: a termination ends it early; null = open ended.
export function effectiveEnd(contract: ContractDates) {
  if (contract.status === "terminated" && contract.terminatedAt) return contract.terminatedAt;
  return contract.endDate;
}

export function displayStatus(contract: ContractDates, today: string): ContractStatus {
  if (contract.status === "terminated") return "terminated";
  if (contract.status === "superseded") return "superseded";
  if (contract.startDate > today) return "not_started";
  const end = effectiveEnd(contract);
  if (end !== null && end < today) return "expired";
  return "active";
}

export function rangesOverlap(a: { start: string; end: string | null }, b: { start: string; end: string | null }) {
  return a.start <= (b.end ?? "9999-12-31") && b.start <= (a.end ?? "9999-12-31");
}

// The contracts a new [start, end] would overlap: stored active ones (superseded / terminated ones
// ended where they ended). `ignoreId` is the contract being edited.
export function overlapping<T extends ContractDates & { id: string }>(contracts: T[], range: { start: string; end: string | null }, ignoreId?: string) {
  return contracts.filter((contract) => contract.id !== ignoreId && contract.status === "active" && rangesOverlap({ start: contract.startDate, end: effectiveEnd(contract) }, range));
}

// HĐ-2026-0007: the next number of the year among existing codes of that shape.
export function nextContractCode(year: number, existingCodes: (string | null)[]) {
  const prefix = `HĐ-${year}-`;
  const max = existingCodes.reduce((highest, code) => {
    if (!code?.startsWith(prefix)) return highest;
    const value = Number(code.slice(prefix.length));
    return Number.isInteger(value) && value > highest ? value : highest;
  }, 0);
  return `${prefix}${String(max + 1).padStart(4, "0")}`;
}

// PL-01, PL-02… of a contract code.
export function nextAppendixCode(contractCode: string, count: number) {
  return `${contractCode}_PL${String(count + 1).padStart(2, "0")}`;
}
