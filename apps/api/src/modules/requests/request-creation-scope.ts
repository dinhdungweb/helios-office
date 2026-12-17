import { ForbiddenException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import { COMPANY_SCOPE, SCOPE_LEVELS, type ResolvedScope, type ScopeLevel } from "../../common/data-scope/data-scope.types";
import { readRequestRules, type OnBehalfMode } from "../attendance-requests/request-rules";
import type { AuthenticatedUser } from "../auth/auth.types";

export const REQUEST_MANAGE_PERMISSIONS = ["permission.requests.manage"] as const;

// LV-40 "Người được phép tạo hộ đơn từ": how wide someone must manage requests. There is one company, so
// "Quản lý tất cả" and "Quản lý công ty" mean the same.
const minimumLevel: Record<Exclude<OnBehalfMode, "everyone">, ScopeLevel> = { all: "company", company: "company", branch: "branch", department: "department" };

// Whom the account may create requests for, or null for nobody.
export async function requestCreationScope(db: Pick<Prisma.TransactionClient, "adminSetting">, dataScope: DataScopeService, user: AuthenticatedUser): Promise<ResolvedScope | null> {
  const account = user.account;
  if (!account?.employeeId) return null;
  if (account.adminRole === "system_admin") return dataScope.resolve(user, REQUEST_MANAGE_PERMISSIONS);
  const { onBehalf } = await readRequestRules(db);
  if (onBehalf === "everyone") return COMPANY_SCOPE;
  if (!(await dataScope.grantsFor(account.id, REQUEST_MANAGE_PERMISSIONS)).length) return null;
  const scope = await dataScope.resolve(user, REQUEST_MANAGE_PERMISSIONS);
  return onBehalf && SCOPE_LEVELS.indexOf(scope.level) < SCOPE_LEVELS.indexOf(minimumLevel[onBehalf]) ? null : scope;
}

export async function requestTargetForOptions(db: Pick<Prisma.TransactionClient, "adminSetting">, dataScope: DataScopeService, user: AuthenticatedUser, targetId?: string) {
  const employeeId = user.account?.employeeId;
  if (!employeeId) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự.");
  if (!targetId || targetId === employeeId) return employeeId;
  const scope = await requestCreationScope(db, dataScope, user);
  if (!scope) throw new ForbiddenException("Bạn chưa có quyền tạo hộ đơn từ.");
  await dataScope.assertEmployeeInScope(scope, targetId);
  return targetId;
}
