// Empty selectors preserve the company calendar. Selections within one field
// are alternatives, and every non-empty field must match the same employee.
type Targets = { departmentIds?: string[]; positionIds?: string[]; jobTitleIds?: string[] };
type Person = { departmentId?: string | null; positionId?: string | null; jobTitleId?: string | null };
export const holidayScopeSelect = { departmentIds: true, positionIds: true, jobTitleIds: true } as const;
export function holidayApplies(day: Targets, person?: Person | null) {
  const matches = (ids: string[] | undefined, id: string | null | undefined) =>
    !ids?.length || (!!id && ids.includes(id));
  return (
    matches(day.departmentIds, person?.departmentId) &&
    matches(day.positionIds, person?.positionId) &&
    matches(day.jobTitleIds, person?.jobTitleId)
  );
}
export function holidayFor<T extends Targets>(day: T | undefined, person?: Person | null) {
  return day && holidayApplies(day, person) ? day : undefined;
}
