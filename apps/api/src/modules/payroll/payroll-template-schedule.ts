import type { PayrollTemplateScheduleDto } from "./payroll-template-configuration";

function localDate(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const read = (type: string) => parts.find(part => part.type === type)!.value;
  return `${read("year")}-${read("month")}-${read("day")}`;
}

// Catch up a missed scheduling window after downtime, without backfilling dates before activation.
export function scheduledPayrollMonths(schedule: PayrollTemplateScheduleDto | undefined, now: Date, activatedAt?: Date): string[] {
  if (!schedule || schedule.mode === "none") return [];
  if (schedule.mode !== "day" && schedule.mode !== "last_day") return [];
  if (schedule.mode === "day" && (!Number.isInteger(schedule.day) || schedule.day! < 1 || schedule.day! > 31)) return [];
  const [year, monthNumber, day] = localDate(now).split("-").map(Number);
  const activated = activatedAt ? localDate(activatedAt) : null;
  const result: string[] = [];
  for (const offset of [-1, 0]) {
    const window = new Date(Date.UTC(year, monthNumber - 1 + offset, 1));
    const lastDay = new Date(Date.UTC(window.getUTCFullYear(), window.getUTCMonth() + 1, 0)).getUTCDate();
    const dueDay = schedule.mode === "last_day" ? lastDay : Math.min(schedule.day!, lastDay);
    const due = `${window.toISOString().slice(0, 7)}-${String(dueDay).padStart(2, "0")}`;
    if ((offset === 0 && day < dueDay) || (activated && due < activated)) continue;
    const target = new Date(Date.UTC(window.getUTCFullYear(), window.getUTCMonth() + (schedule.month === "previous" ? -1 : 0), 1));
    result.push(target.toISOString().slice(0, 7));
  }
  return [...new Set(result)];
}
