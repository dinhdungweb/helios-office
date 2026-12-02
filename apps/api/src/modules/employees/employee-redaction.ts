import { SENSITIVE_PROFILE_KEYS } from "../employee-records/profile-data-split";

// Phase 4 task 6 (CORE-21): what an Employee row may show outside the records API. The encrypted
// numbers and their blind indexes never leave it (an index still tells whether two people share a
// number), and profileData loses the personal keys an old form may have left there as plain text,
// plus anything encrypted. Used for API answers and audit log values.

const HIDDEN_COLUMNS = ["taxCode", "taxCodeIndex", "socialInsuranceNumber", "socialInsuranceIndex"];

export function redactProfileData(data: unknown): unknown {
  if (!data || typeof data !== "object" || Array.isArray(data)) return data;
  return Object.fromEntries(
    Object.entries(data as Record<string, unknown>).filter(
      ([key, value]) => !SENSITIVE_PROFILE_KEYS.includes(key) && !(typeof value === "string" && value.startsWith("pii:"))
    )
  );
}

export function redactEmployee<T>(employee: T): T {
  if (!employee || typeof employee !== "object") return employee;
  const copy: Record<string, unknown> = { ...(employee as Record<string, unknown>) };
  for (const column of HIDDEN_COLUMNS) delete copy[column];
  if ("profileData" in copy) copy.profileData = redactProfileData(copy.profileData);
  return copy as T;
}

// The same, at any depth: a nested manager, an account's employee, an audit value { employee, … }.
// Only plain objects are walked, so Dates and Decimals pass through untouched.
export function redactDeep<T>(value: T): T {
  if (Array.isArray(value)) return value.map(redactDeep) as T;
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) return value;
  const object = "profileData" in value || "taxCodeIndex" in value ? (redactEmployee(value) as Record<string, unknown>) : (value as Record<string, unknown>);
  return Object.fromEntries(Object.entries(object).map(([key, item]) => [key, key === "profileData" ? item : redactDeep(item)])) as T;
}
