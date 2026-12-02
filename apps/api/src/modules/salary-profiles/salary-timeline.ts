// PY-07 (docs/design/employee-profile-contract.md §4.6): the effective-date rules of salary profiles,
// kept pure so the edge days are easy to test. Days are "YYYY-MM-DD" (company calendar dates).

export type TimelineRow = { id: string; effectiveFrom: string; effectiveTo: string | null };

export function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// A row whose end is before its start was replaced by a row added for the same day: it never applies.
export function isReplaced(row: TimelineRow) {
  return row.effectiveTo !== null && row.effectiveTo < row.effectiveFrom;
}

export function covers(row: TimelineRow, day: string) {
  return !isReplaced(row) && row.effectiveFrom <= day && (row.effectiveTo === null || row.effectiveTo >= day);
}

// The row in force on a day, if any.
export function rowAt<T extends TimelineRow>(rows: T[], day: string): T | null {
  return rows.find((row) => covers(row, day)) ?? null;
}

// Adding a row from `from`:
// - the row in force the day before `from` (or any row still open over `from`) ends on from − 1;
// - a row that starts the same day is replaced (it ends on from − 1 too, before its own start);
// - the new row ends the day before the next row that starts later, or stays open.
// Rows are never deleted or rewritten otherwise, so the history stays readable.
export function planInsert(rows: TimelineRow[], from: string): { close: { id: string; effectiveTo: string }[]; effectiveTo: string | null } {
  const dayBefore = addDays(from, -1);
  const live = rows.filter((row) => !isReplaced(row));
  const close = live
    .filter((row) => row.effectiveFrom <= from && (row.effectiveTo === null || row.effectiveTo >= from))
    .map((row) => ({ id: row.id, effectiveTo: dayBefore }));
  const next = live.filter((row) => row.effectiveFrom > from).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))[0];
  return { close, effectiveTo: next ? addDays(next.effectiveFrom, -1) : null };
}
