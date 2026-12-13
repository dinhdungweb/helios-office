import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";

// A tab may narrow the caller's visible templates, never replace the visibility predicate.
export function templateTabWhere(input?: string): Prisma.AttendanceTemplateWhereInput {
  if (!input) return {};
  const invalid = new BadRequestException("Bộ lọc tab bảng chấm công không hợp lệ.");
  let groups: unknown;
  try { groups = JSON.parse(input); } catch { throw invalid; }
  if (!Array.isArray(groups) || groups.length > 10) throw invalid;
  const OR: Prisma.AttendanceTemplateWhereInput[] = [];
  for (const group of groups) {
    if (!group || typeof group !== "object" || Array.isArray(group)) throw invalid;
    const conditions: Prisma.AttendanceTemplateWhereInput = {};
    for (const [field, value] of Object.entries(group)) {
      if (field === "name") {
        if (typeof value !== "string" || value.length > 200) throw invalid;
        if (value.trim()) conditions.name = { contains: value.trim().replace(/[\\%_]/g, "\\$&"), mode: "insensitive" };
      } else if (field === "subjectMode" || field === "active") {
        const options = field === "active" ? ["active", "inactive"] : ["list", "criteria"];
        if (!Array.isArray(value) || value.length > 2 || value.some(item => !options.includes(item))) throw invalid;
        if (!value.length) continue;
        if (field === "subjectMode") conditions.subjectMode = { in: value };
        else if (new Set(value).size === 1) conditions.active = value[0] === "active";
      } else throw invalid;
    }
    if (Object.keys(conditions).length) OR.push(conditions);
    else if (group.active?.length === 2) OR.push({ OR: [{active: true}, {active: false}] });
  }
  return OR.length ? { OR } : {};
}
