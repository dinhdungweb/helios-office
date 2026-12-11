// AT-54: pure rules for role salaries (mobile / concurrent).

export type RoleSalaryPeriod = { departmentId: string; positionId: string | null; effectiveFrom: string; effectiveTo: string | null };

// Periods of the same department and position must not overlap; returns the first clash, if any.
export function overlappingPeriod<T extends RoleSalaryPeriod>(items: T[]): [T, T] | null {
  const sorted = [...items].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const a = sorted[i];
      const b = sorted[j];
      if (a.departmentId !== b.departmentId || a.positionId !== b.positionId) continue;
      if (a.effectiveTo === null || a.effectiveTo >= b.effectiveFrom) return [a, b];
    }
  }
  return null;
}

// The row in force on a day: the latest start among the rows covering it.
export function roleSalaryAt<T extends { effectiveFrom: string; effectiveTo: string | null }>(rows: T[], day: string): T | null {
  return rows
    .filter((row) => row.effectiveFrom <= day && (row.effectiveTo === null || row.effectiveTo >= day))
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0] ?? null;
}
