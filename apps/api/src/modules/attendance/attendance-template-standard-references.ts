import type {Prisma} from "@prisma/client";
import type {PrismaService} from "../../common/prisma/prisma.service";
import type {TemplateStandardRule} from "./attendance-template-standards";

type Stored = {standardRules: Prisma.JsonValue};
type Targets = Pick<TemplateStandardRule, "departmentIds" | "positionIds">;

function hasTargets(row: unknown): row is Targets {
  return !!row && typeof row === "object"
    && "departmentIds" in row && Array.isArray(row.departmentIds) && row.departmentIds.every(id => typeof id === "string")
    && "positionIds" in row && Array.isArray(row.positionIds) && row.positionIds.every(id => typeof id === "string");
}

// Only check IDs already saved on a visible template. The editor's scoped
// catalog can omit valid entries, including archived or currently empty groups.
async function removedTargets(db: PrismaService, templates: Stored[]) {
  const departments = new Set<string>(), positions = new Set<string>();
  for (const {standardRules} of templates) {
    if (!Array.isArray(standardRules)) continue;
    for (const row of standardRules) {
      if (!hasTargets(row)) continue;
      row.departmentIds.forEach(id => departments.add(id));
      row.positionIds.forEach(id => positions.add(id));
    }
  }
  const [existingDepartments, existingPositions] = await Promise.all([
    departments.size ? db.department.findMany({where: {id: {in: [...departments]}}, select: {id: true}}) : [],
    positions.size ? db.jobPosition.findMany({where: {id: {in: [...positions]}}, select: {id: true}}) : []
  ]);
  existingDepartments.forEach(({id}) => departments.delete(id));
  existingPositions.forEach(({id}) => positions.delete(id));
  return {departments, positions};
}

function withoutRemoved(row: Targets, removed: Awaited<ReturnType<typeof removedTargets>>) {
  return {
    departmentIds: row.departmentIds.filter(id => !removed.departments.has(id)),
    positionIds: row.positionIds.filter(id => !removed.positions.has(id))
  };
}

// Project the configuration without rewriting history or widening a live
// calculation before the editor actually saves the new "All" selection.
export async function visibleStandardTargets<T extends Stored>(db: PrismaService, templates: T[]): Promise<T[]> {
  const removed = await removedTargets(db, templates);
  if (!removed.departments.size && !removed.positions.size) return templates;
  return templates.map(template => {
    if (!Array.isArray(template.standardRules)) return template;
    return {...template, standardRules: template.standardRules.map(row =>
      hasTargets(row) ? {...row, ...withoutRemoved(row, removed)} : row)};
  });
}

// An open form may still submit an ID deleted since it was loaded. Never
// discard a new or out-of-scope ID: the regular validation must reject it.
export async function standardTargetsForUpdate(db: PrismaService, before: Stored, input: TemplateStandardRule[] | undefined) {
  const stored = before.standardRules;
  if (!Array.isArray(stored)) return input ?? stored;
  const removed = await removedTargets(db, [before]);
  return (input ?? stored).map((row, index) => {
    const previous = stored[index];
    if (!hasTargets(row) || !hasTargets(previous)) return row;
    return {...row,
      departmentIds: row.departmentIds.filter(id => !removed.departments.has(id) || !previous.departmentIds.includes(id)),
      positionIds: row.positionIds.filter(id => !removed.positions.has(id) || !previous.positionIds.includes(id))
    };
  });
}
