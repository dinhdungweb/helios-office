// Dates here are calendar labels in the company time zone, never browser-local instants.
export function punchDay(date: string, offset: number) {
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return "";
  const ms = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(ms)) return "";
  return new Date(ms + offset * 86400000).toISOString().slice(0, 10);
}

type Day = { date: string; shift: { code: string; startMinute: number; endMinute: number } | null };

export function checkOutDates(
  date: string, time: string, today: Day | null, previous: Day | null, chosen?: string
) {
  const [hour, minute] = time.split(":").map(Number);
  const out = hour * 60 + minute;
  const earlier = previous?.shift;
  const current = today?.shift;
  const canUsePrevious = earlier && earlier.endMinute <= earlier.startMinute &&
    previous.date === punchDay(date, -1) && out >= 0 && out <= earlier.endMinute;
  const dates = [];
  if (canUsePrevious) dates.push({ value: previous.date, code: earlier.code });
  if (current && today.date === date) dates.push({ value: date, code: current.code });
  const preferred = canUsePrevious && (!current || current.endMinute <= current.startMinute || out < current.startMinute)
    ? previous.date : date;
  return { dates, workDate: dates.find(d => d.value === chosen)?.value ?? preferred };
}
