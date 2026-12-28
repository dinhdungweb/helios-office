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

// Only this subset of the ten-tab editor belongs to the employee endpoint.
// Personal numbers, files and salary drafts have their own scoped endpoints.
const coreKeys = new Set([
  "employeeId", "currentAccountId", "accountId", "code", "fullName", "departmentId", "status",
  "startDate", "positionId", "jobTitleId", "managerId", "employeeType", "avatarUrl", "workEmail",
  "workPhone", "officialStartDate", "endDate", "attendanceCode", "attendanceMode", "payrollTemplate",
  "minimumWageRegionId", "standardWorkdays", "customFieldsJson"
]);
const profileKeys = [
  "salutation","permanentWardCode","permanentWardName","permanentProvince","permanentFullAddress",
  "profileCode", "birthDate", "gender", "militaryStatus", "birthPlace", "hometown",
  "nationality", "maritalStatus", "ethnicity", "religion", "syncCode", "generalEducation",
  "previousExperienceYears", "major", "highestEducation", "gpsAttendanceLocation",
  "phone", "email", "permanentAddress", "permanentWard", "currentAddress", "currentWard",
  "note", "workplace", "workMode", "salaryForm", "skillCoefficient", "contractRankId",
  "birthCount", "dueDate", "bloodPressure", "heartRate", "height", "weight", "bloodType",
  "onboardingStatus"
];

export function profileEditorChanges(initial: FormData, current: FormData) {
  const changes = employeeEditChanges(initial, current);
  for (const key of Array.from(changes.keys())) {
    if (!coreKeys.has(key)) changes.delete(key);
  }
  const patch: Record<string, unknown> = {};
  for (const key of profileKeys) {
    const after = current.get(key);
    if (typeof after !== "string" || !initial.has(key) || after === initial.get(key)) continue;
    patch[key] = after.trim() || null;
    if (key === "email") patch.personalEmail = patch.email;
  }
  for (const key of new Set([...initial.keys(),...current.keys()])) {
    const after = current.get(key);
    if (/^onboardingItem\d+$/.test(key)) {
      if (initial.get(key)!==after || patch.onboardingStatus==="complete")
        patch[key] = after === "true" || after === "on";
    } else if (/^onboardingDate\d+$/.test(key) && (initial.get(key)||null)!==(after||null)) {
      patch[key] = after || null;
    }
  }
  for (const key of ["partyHistory", "relatedObjects"]) {
    const after = current.get(key);
    if (typeof after === "string" && initial.has(key) && after !== initial.get(key)) patch[key] = JSON.parse(after);
  }
  if (Object.keys(patch).length) changes.set("profileChanges", JSON.stringify(patch));
  return changes;
}

export function readProfileChanges(data: FormData): Record<string, unknown> | undefined {
  const raw = data.get("profileChanges");
  if (raw === null) return;
  const invalid = new Error("Thông tin hồ sơ không hợp lệ. Vui lòng kiểm tra lại.");
  if (typeof raw !== "string") throw invalid;
  let patch;
  try {
    patch = JSON.parse(raw);
  } catch {
    throw invalid;
  }
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) throw invalid;
  for (const [key, value] of Object.entries(patch)) {
    if (profileKeys.includes(key) || key === "personalEmail") {
      if (value !== null && typeof value !== "string") throw invalid;
    } else if (/^onboardingItem([1-9]|1[0-9]|2[0-2]|[1-9]\d{2,9})$/.test(key)) {
      if (typeof value !== "boolean") throw invalid;
    } else if (/^onboardingDate([1-9]|1[0-9]|2[0-2]|[1-9]\d{2,9})$/.test(key)) {
      if (value !== null && (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))) throw invalid;
    } else if (key === "partyHistory" || key === "relatedObjects") {
      if (!Array.isArray(value)) throw invalid;
    } else throw invalid;
  }
  return Object.keys(patch).length ? patch : undefined;
}
