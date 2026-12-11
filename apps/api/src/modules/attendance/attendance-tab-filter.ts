import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

// AT-57: 1Office "THÊM TAB" — a custom tab on an attendance board carries a filter. Groups are joined with OR
// ("Hoặc"); inside a group every filled condition must hold. Phòng ban "thuộc" includes sub-departments.
export type AttendanceTabFilterGroup = { departmentIds: string[]; positionIds: string[]; jobTitleIds: string[] };

const FIELDS = ["departmentIds", "positionIds", "jobTitleIds"] as const;
const MAX_GROUPS = 10;
const MAX_IDS = 200;

export function parseAttendanceTabFilter(raw?: string): AttendanceTabFilterGroup[] {
  if (!raw) return [];
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new BadRequestException("Bộ lọc tab không hợp lệ.");
  }
  if (!Array.isArray(value) || value.length > MAX_GROUPS) throw new BadRequestException("Bộ lọc tab không hợp lệ.");
  const groups: AttendanceTabFilterGroup[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw new BadRequestException("Bộ lọc tab không hợp lệ.");
    const group = { departmentIds: [], positionIds: [], jobTitleIds: [] } as AttendanceTabFilterGroup;
    for (const field of FIELDS) {
      const ids = (entry as Record<string, unknown>)[field];
      if (ids === undefined) continue;
      if (!Array.isArray(ids) || ids.length > MAX_IDS || ids.some((id) => typeof id !== "string" || !id || id.length > 64)) {
        throw new BadRequestException("Bộ lọc tab không hợp lệ.");
      }
      group[field] = [...new Set(ids as string[])];
    }
    if (FIELDS.some((field) => group[field].length)) groups.push(group);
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

export function attendanceTabFilterWhere(groups: AttendanceTabFilterGroup[], departments: Array<{ id: string; parentId: string | null }>): Prisma.EmployeeWhereInput {
  if (!groups.length) return {};
  return {
    OR: groups.map((group) => ({
      AND: [
        group.departmentIds.length ? { departmentId: { in: departmentsWithChildren(group.departmentIds, departments) } } : {},
        group.positionIds.length ? { positionId: { in: group.positionIds } } : {},
        group.jobTitleIds.length ? { jobTitleId: { in: group.jobTitleIds } } : {}
      ]
    }))
  };
}
