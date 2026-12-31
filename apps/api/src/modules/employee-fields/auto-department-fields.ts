import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { definitionKey, employeeCustomValueKey } from "./employee-field-keys";
import { normalizeEmployeeField, type EmployeeFieldDefinition } from "./employee-field-values";

type Db = Prisma.TransactionClient;
type Unit = { id: string; parentId: string | null };

// Filled by the system: absent from forms and imports.
export const isAutoDepartmentField = (field: EmployeeFieldDefinition) => field.autoDepartmentLevel != null;

// Level 1 is the top of the tree. Null when the employee's department sits above the level asked for.
export function departmentAtLevel(units: Map<string, Unit>, departmentId: string, level: number) {
  const path: string[] = [];
  let unit = units.get(departmentId);
  while (unit && !path.includes(unit.id)) {
    path.unshift(unit.id);
    unit = unit.parentId ? units.get(unit.parentId) : undefined;
  }
  return path[level - 1] ?? null;
}

export async function autoDepartmentFields(db: Db, pii: PiiCipherService) {
  const rows = await db.employeeField.findMany({ where: { active: true, type: "department" }, select: { id: true, definition: true } });
  return rows.flatMap((row) => {
    const level = normalizeEmployeeField(JSON.parse(pii.decrypt(row.definition, definitionKey))).autoDepartmentLevel;
    return level == null ? [] : [{ id: row.id, level }];
  });
}

// HR-35: call in the transaction that sets an employee's department, with that employee locked.
export async function fillAutoDepartmentFields(db: Db, pii: PiiCipherService, employeeIds: string[]) {
  const fields = await autoDepartmentFields(db, pii);
  if (!fields.length || !employeeIds.length) return 0;
  const employees = await db.employee.findMany({ where: { id: { in: employeeIds } }, select: { id: true, departmentId: true } });
  const units = new Map((await db.department.findMany({ select: { id: true, parentId: true } })).map((unit) => [unit.id, unit]));
  const stored = new Map((await db.employeeCustomFieldValue.findMany({
    where: { employeeId: { in: employeeIds }, fieldId: { in: fields.map(({ id }) => id) } }
  })).map((row) => [row.employeeId + "/" + row.fieldId, row]));

  const added: Prisma.EmployeeCustomFieldValueCreateManyInput[] = [];
  let changed = 0;
  for (const employee of employees) for (const field of fields) {
    const key = employeeCustomValueKey(employee.id, field.id);
    const row = stored.get(employee.id + "/" + field.id);
    const wanted = departmentAtLevel(units, employee.departmentId, field.level);
    const current = row ? JSON.parse(pii.decrypt(row.value, key)) as unknown : null;
    if (row ? current === wanted : wanted === null) continue;
    changed += 1;
    const where = { employeeId_fieldId: { employeeId: employee.id, fieldId: field.id } };
    if (wanted === null) {
      await db.employeeCustomFieldValue.delete({ where });
      continue;
    }
    const value = pii.encrypt(JSON.stringify(wanted), key);
    if (row) await db.employeeCustomFieldValue.update({ where, data: { value, version: { increment: 1 } } });
    else added.push({ employeeId: employee.id, fieldId: field.id, value });
  }
  if (added.length) await db.employeeCustomFieldValue.createMany({ data: added });
  return changed;
}
