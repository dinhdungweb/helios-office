import { ForbiddenException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { TransferContext } from "../../common/import-export/import-export.types";
import type { PrismaService } from "../../common/prisma/prisma.service";

// Bulk jobs run later. They may only use the scope granted both when queued and when processed.
export async function contractTransferAccess(
  prisma: PrismaService,
  scopes: DataScopeService,
  context: TransferContext,
  keys: readonly string[]
) {
  const account = await prisma.userAccount.findUnique({
    where: { id: context.accountId },
    select: { id: true, adminRole: true, accountStatus: true, email: true, displayName: true, employee: { select: { id: true } } }
  });
  if (!account || account.accountStatus !== "active") throw new ForbiddenException("Tài khoản không còn quyền xử lý hợp đồng.");
  const effectivePermissionKeys = (await scopes.grantsFor(account.id, keys)).map(({ key }) => key);
  if (account.adminRole !== "system_admin" && !effectivePermissionKeys.length) {
    throw new ForbiddenException("Tài khoản không còn quyền xử lý hợp đồng.");
  }
  const { employee, ...details } = account;
  const employeeId = employee?.id ?? null;
  const user = {
    sub: account.id, roles: [], claims: {},
    account: { ...details, employeeId, effectivePermissionKeys }
  };
  const scope = await scopes.resolve(user, keys);
  return {
    user,
    actor: { accountId: account.id, employeeId },
    employeeWhere: { AND: [scopes.employeeWhere(context.scope), scopes.employeeWhere(scope)] } satisfies Prisma.EmployeeWhereInput
  };
}

// All writers that can add or extend an interval use the same employee lock.
export async function lockContractEmployees(tx: Prisma.TransactionClient, employeeIds: string[]) {
  if (!employeeIds.length) return;
  await tx.$queryRaw`SELECT id FROM "Employee" WHERE id IN (${Prisma.join(employeeIds)}) ORDER BY id FOR UPDATE`;
}
