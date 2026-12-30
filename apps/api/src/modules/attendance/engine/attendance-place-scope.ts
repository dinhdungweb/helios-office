import { zonedInstant } from "./zoned-time";

type Person = { id: string; departmentId: string };
type Targets = { employeeIds?: string[]; departmentIds?: string[] };
type Exceptions = { gpsExemptEmployeeIds?: string[]; gpsExemptDepartmentIds?: string[] };

export function appliesToPerson(place: Targets, person: Person) {
  return (
    (!place.employeeIds?.length && !place.departmentIds?.length) ||
    !!place.employeeIds?.includes(person.id) ||
    !!place.departmentIds?.includes(person.departmentId)
  );
}

export function exemptFromGpsDevice(policy: Exceptions, person: Person) {
  return !!policy.gpsExemptEmployeeIds?.includes(person.id) || !!policy.gpsExemptDepartmentIds?.includes(person.departmentId);
}

export function profileGpsIds(profile: unknown) {
  const value = record(profile)?.gpsAttendanceLocation;
  const list = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,;|]/) : [];
  return new Set(
    list
      .filter((id): id is string => typeof id === "string")
      .map((id) => id.trim())
      .filter(Boolean)
  );
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function minute(value: unknown) {
  const match = typeof value === "string" && /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

// Only approved intervals containing the punch may contribute sites. Include the
// whole final clock minute so a checkout at 21:00:35 counts for an end of 21:00.
export function activeOvertimeSites(requests: Array<{ payload: unknown }>, now: number, zone: string) {
  const ids = new Set<string>();
  let active = false;
  for (const { payload } of requests) {
    const ranges = record(payload)?.ranges;
    for (const value of Array.isArray(ranges) && ranges.length ? ranges : [payload]) {
      const row = record(value);
      if (!row || typeof row.date !== "string" || !/^\d{4}-\d\d-\d\d$/.test(row.date)) continue;
      const start = minute(row.fromTime);
      const end = minute(row.toTime);
      if (start === null || end === null || end === start) continue;
      if (now < zonedInstant(row.date, start, zone) || now >= zonedInstant(row.date, end + 1 + (end < start ? 1440 : 0), zone))
        continue;
      active = true;
      for (const field of [row.gpsLocationIds, row.wifiLocationIds]) {
        if (Array.isArray(field)) for (const id of field) if (typeof id === "string" && id) ids.add(id);
      }
    }
  }
  return { active, ids };
}
