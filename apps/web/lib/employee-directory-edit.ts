import type { EmployeeFieldValue } from "./employee-fields";

// Compare to the rendered defaults, not the database values. The editor shows
// suggestions such as 26 workdays even when the stored setting is null.
export function employeeEditChanges(initial: FormData, current: FormData) {
  const changes = new FormData();
  for (const [key, before] of initial) {
    const after = current.get(key);
    if (after !== null && (key === "employeeId" || key === "currentAccountId" || after !== before)) {
      changes.set(key, after);
    }
  }
  // This group is loaded asynchronously, and serializes only when edited.
  const custom = current.get("customFieldsJson");
  if (custom !== null) changes.set("customFieldsJson", custom);
  return changes;
}

export function readDirectoryCustomValues(data: FormData): { values: EmployeeFieldValue[] } | undefined {
  const raw = data.get("customFieldsJson");
  if (raw === null) return undefined;
  const invalid = new Error("Dữ liệu trường tùy biến không hợp lệ. Vui lòng mở lại hồ sơ.");
  if (typeof raw !== "string") throw invalid;
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw invalid;
  }
  if (!Array.isArray(parsed?.values) || !parsed.values.length || parsed.values.length > 200) throw invalid;
  const values = parsed.values.map((row: EmployeeFieldValue) => {
    if (!row || typeof row.fieldId !== "string" || !row.fieldId ||
        !Number.isInteger(row.fieldVersion) || row.fieldVersion < 1 ||
        !Number.isInteger(row.version) || row.version < 0 || !Object.hasOwn(row, "value")) throw invalid;
    const { fieldId, fieldVersion, version, value } = row;
    return { fieldId, fieldVersion, version, value };
  });
  return { values };
}
