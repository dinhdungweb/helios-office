import type { Prisma } from "@prisma/client";

export function linksPayrollSummary(value: Prisma.JsonValue | null): boolean {
  return !value || typeof value !== "object" || Array.isArray(value) || value.linkSummary !== false;
}
