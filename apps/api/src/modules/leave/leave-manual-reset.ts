import { leaveSnapshot, type Movement } from "./leave-report-math";

// A seniority replacement also retires the unused policy balance (Trial 13165).
// Correct the ledger with deltas, never overwrite the original entries or approved requests.
type Grant = "annual" | "carryover" | "seniority";
export type Correction = Movement & {
  category: Grant | "used" | "advance";
  field: "expired" | "used" | "adjusted";
};
type ManualRow = { date: string; category: string; amount: number };
const round = (n: number) => Math.round(n * 100) / 100;
export function manualCorrections(
  rows: ManualRow[],
  previous: Movement[],
  external: Movement[] = [],
): Correction[] {
  const changes = new Map<string, Correction>();
  function add(c: Correction) {
    const key = [c.date, c.field, c.category].join(":");
    changes.set(key, {
      ...c,
      amount: round((changes.get(key)?.amount ?? 0) + c.amount),
    });
  }
  const sorted = rows.slice().sort((a, b) => a.date.localeCompare(b.date));
  const lastUsed = sorted
    .filter((m) => m.category === "used" && m.amount >= 0)
    .at(-1);
  const replay = external.slice();
  const prior = new Map<Grant, number>();
  for (const row of sorted) {
    const { date, category, amount } = row;
    if (category === "advance") {
      // A monthly allowance is not a grant of paid days. Keep the entered value on the form.
      add({ date, category, field: "adjusted", amount: -amount });
    } else if (category === "used") {
      if (row !== lastUsed && amount >= 0)
        add({ date, category, field: "used", amount: -amount });
      else replay.push({ date, category, field: "used", amount });
    } else if (
      category === "annual" ||
      category === "seniority" ||
      category === "carryover"
    ) {
      const cap = prior.get(category) ?? 0;
      if ((category === "seniority" || cap > 0) && amount >= 0) {
        const previousGrants = replay.filter(e => e.date < date);
        // Include the replacement in the allocation window, not in the amount to expire.
        if (category === "annual") previousGrants.push({ date, category, field: "adjusted", amount });
        const balance = leaveSnapshot(previousGrants, date)[category];
        const unused = balance.closing - (category === "annual" ? amount : 0);
        const expired = round(Math.max(0,
          category === "seniority" ? unused : Math.min(cap, unused),
        ));
        if (expired) {
          const entry: Correction = {
            date,
            category,
            field: "expired",
            amount: expired,
          };
          add(entry);
          replay.push(entry);
        }
      }
      replay.push({
        date,
        category,
        field: category === "carryover" ? "carriedOver" : "adjusted",
        amount,
      });
      prior.set(category, amount >= 0 ? amount : Math.max(0, cap + amount));
    }
  }
  for (const m of previous) add({ ...m, amount: -m.amount } as Correction);
  return [...changes.values()].filter((m) => m.amount !== 0);
}
