import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

// AT-57: 1Office "THÊM TAB" — a custom tab on an attendance board carries a filter. Groups are joined with OR
// ("Hoặc"); inside a group every filled condition must hold. Each page allows its own fields, like Trial:
// id lists ("thuộc"; Phòng ban includes sub-departments), text ("chứa cụm từ") and dates ("bằng").
const ID_FIELDS = ["departmentIds", "positionIds", "jobTitleIds", "employeeIds"] as const;
const TEXT_FIELDS = ["code", "fullName", "jobTitleName", "positionName"] as const;
const DATE_FIELDS = ["startDate", "endDate"] as const;
export type AttendanceTabFilterField = (typeof ID_FIELDS)[number] | (typeof TEXT_FIELDS)[number] | (typeof DATE_FIELDS)[number];
export type AttendanceTabFilterGroup = Partial<Record<(typeof ID_FIELDS)[number], string[]> & Record<(typeof TEXT_FIELDS)[number] | (typeof DATE_FIELDS)[number], string>>;

export const EMPLOYEE_TAB_FIELDS: readonly AttendanceTabFilterField[] = ["departmentIds", "positionIds", "jobTitleIds"];
export const AUTOMATIC_TAB_FIELDS: readonly AttendanceTabFilterField[] = ["employeeIds", "startDate", "endDate", "code", "fullName", "departmentIds", "positionIds", "jobTitleName", "positionName"];

const MAX_GROUPS = 10;
const MAX_IDS = 200;
const invalid = () => new BadRequestException("Bộ lọc tab không hợp lệ.");
const is = <T extends string>(list: readonly T[], value: string): value is T => (list as readonly string[]).includes(value);

export function parseAttendanceTabFilter(raw: string | undefined, allowed: readonly AttendanceTabFilterField[] = EMPLOYEE_TAB_FIELDS): AttendanceTabFilterGroup[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw invalid();
  }
  if (!Array.isArray(value) || value.length > MAX_GROUPS) throw invalid();
  const groups: AttendanceTabFilterGroup[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw invalid();
    const group: AttendanceTabFilterGroup = {};
    for (const [field, raw] of Object.entries(entry as Record<string, unknown>)) {
      if (!is(allowed, field)) throw invalid();
      if (is(ID_FIELDS, field)) {
        if (!Array.isArray(raw) || raw.length > MAX_IDS || raw.some((id) => typeof id !== "string" || !id || id.length > 64)) throw invalid();
        if (raw.length) group[field] = [...new Set(raw as string[])];
      } else if (is(TEXT_FIELDS, field)) {
        if (typeof raw !== "string" || raw.length > 200) throw invalid();
        if (raw.trim()) group[field] = raw.trim();
      } else {
        if (typeof raw !== "string" || (raw && !/^\d{4}-\d{2}-\d{2}$/.test(raw))) throw invalid();
        if (raw) group[field as (typeof DATE_FIELDS)[number]] = raw;
      }
    }
    if (Object.keys(group).length) groups.push(group);
  }
  return groups;
}

export function departmentsWithChildren(ids: string[], departments: Array<{ id: string; parentId: string | null }>) {
  const children = new Map<string, string[]>();
  for (const department of departments) {
    if (!department.parentId) continue;
    children.set(department.parentId, [...(children.get(department.parentId) ?? []), department.id]);
  }
  const seen = new Set<string>();
  const queue = [...ids];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    queue.push(...(children.get(id) ?? []));
  }
  return [...seen];
}

const contains = (text: string) => ({ contains: text, mode: "insensitive" as const });

function employeeConditions(group: AttendanceTabFilterGroup, departments: Array<{ id: string; parentId: string | null }>): Prisma.EmployeeWhereInput[] {
  const conditions: Prisma.EmployeeWhereInput[] = [];
  if (group.departmentIds) conditions.push({ departmentId: { in: departmentsWithChildren(group.departmentIds, departments) } });
  if (group.positionIds) conditions.push({ positionId: { in: group.positionIds } });
  if (group.jobTitleIds) conditions.push({ jobTitleId: { in: group.jobTitleIds } });
  if (group.employeeIds) conditions.push({ id: { in: group.employeeIds } });
  if (group.code) conditions.push({ code: contains(group.code) });
  if (group.fullName) conditions.push({ fullName: contains(group.fullName) });
  if (group.jobTitleName) conditions.push({ jobTitle: { name: contains(group.jobTitleName) } });
  return conditions;
}

export function attendanceTabFilterWhere(groups: AttendanceTabFilterGroup[], departments: Array<{ id: string; parentId: string | null }>): Prisma.EmployeeWhereInput {
  if (!groups.length) return {};
  return { OR: groups.map((group) => ({ AND: employeeConditions(group, departments) })) };
}

// Tự động chấm công lists rules: employee fields go through the relation, Bắt đầu / Kết thúc are the rule's dates.
export function automaticTabFilterWhere(groups: AttendanceTabFilterGroup[], departments: Array<{ id: string; parentId: string | null }>): Prisma.AutomaticAttendanceRuleWhereInput {
  if (!groups.length) return {};
  return {
    OR: groups.map((group) => {
      const conditions: Prisma.AutomaticAttendanceRuleWhereInput[] = [];
      const person = employeeConditions(group, departments);
      if (person.length) conditions.push({ employee: { AND: person } });
      if (group.positionName) conditions.push({ employee: { position: { name: contains(group.positionName) } } });
      if (group.startDate) conditions.push({ startDate: new Date(`${group.startDate}T00:00:00.000Z`) });
      if (group.endDate) conditions.push({ endDate: new Date(`${group.endDate}T00:00:00.000Z`) });
      return { AND: conditions };
    })
  };
}
