import type { Prisma } from "@prisma/client";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";

export async function coversPayrollCycle(tx: Prisma.TransactionClient, id: string, scope: ResolvedScope, scopes: DataScopeService) {
  return Boolean(await tx.payrollCycle.findFirst({
    where: scope.level === "company" ? { id, deletedAt: null } : {
      id, deletedAt: null,
      OR: [{ members: { some: {} } }, { items: { some: {} } }],
      members: { every: scopes.viaEmployee(scope) },
      items: { every: scopes.viaEmployee(scope) }
    },
    select: { id: true }
  }));
}

export function employedDuringPayroll(periodStart: Date, periodEnd: Date): Prisma.EmployeeWhereInput {
  const after = new Date(Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth(), periodEnd.getUTCDate() + 1));
  return {
    startDate: { lt: after },
    OR: [{ endDate: null, status: { not: "resigned" } }, { endDate: { gte: periodStart } }]
  };
}
