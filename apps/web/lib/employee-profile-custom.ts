import type { EmployeeFieldDefinition, EmployeeFieldValue } from "./employee-fields";

type Row = Record<string, unknown>;

export function newProfileRow(field: EmployeeFieldDefinition): Row {
  return Object.fromEntries(field.children.map(child => [child.id!, child.defaultValue ?? null]));
}

function isEmpty(value: unknown) {
  return value == null || (typeof value === "string" && !value.trim()) || (Array.isArray(value) && !value.length);
}

export function isBlankProfileRow(row: Row) {
  return Object.values(row).every(isEmpty);
}

// The system fills these from the employee's department, so a form neither shows nor sends them.
export const isTypedField = (field: EmployeeFieldDefinition) => field.autoDepartmentLevel == null;

// The first row is an editing affordance, not a health record. Keep incomplete
// non-empty rows so the server can still validate required child fields.
export function profileCustomValues(fields: EmployeeFieldDefinition[], values: EmployeeFieldValue[]) {
  const tables = new Set(fields.filter(field => field.type === "tableplus").map(field => field.id));
  const automatic = new Set(fields.filter(field => !isTypedField(field)).map(field => field.id));
  return values.filter(entry => !automatic.has(entry.fieldId)).map(entry => {
    if (!tables.has(entry.fieldId) || !Array.isArray(entry.value)) return entry;
    const rows = (entry.value as Row[]).filter(row => !isBlankProfileRow(row));
    return { ...entry, value: rows.length ? rows : null };
  });
}
