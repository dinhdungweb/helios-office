import type { Prisma } from "@prisma/client";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";

export function employeeListDetails(
  row: { id: string; departmentId: string; employeeType: string | null },
  profile: Prisma.JsonValue | undefined,
  scope: ResolvedScope | null
) {
  if (!scope || (scope.level !== "company"
    && !scope.employeeIds.includes(row.id)
    && !scope.departmentIds.includes(row.departmentId))) return {};
  const legacy = profile && typeof profile === "object" && !Array.isArray(profile) ? profile.laborType : null;
  return {
    employeeType: row.employeeType?.trim() || (typeof legacy === "string" && legacy.trim()) || null,
    profileData: employeeListProfile(profile)
  };
}

// This is a projection for the paginated HR table, never forward the full personnel file.
export function employeeListProfile(profile: Prisma.JsonValue | undefined) {
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return {};
  const fields: Record<string, string> = {};
  for (const key of ["birthDate", "gender", "contractRankId"]) {
    const value = profile[key];
    if (typeof value === "string" && value.trim()) fields[key] = value.trim();
  }
  return fields;
}
