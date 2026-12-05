import { ForbiddenException } from "@nestjs/common";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { AuthenticatedUser } from "../auth/auth.types";

export const REQUEST_MANAGE_PERMISSIONS = ["permission.requests.manage"] as const;

export async function requestCreationScope(dataScope: DataScopeService, user: AuthenticatedUser) {
  const account = user.account;
  if (!account?.employeeId) return null;
  if (account.adminRole !== "system_admin" && !(await dataScope.grantsFor(account.id, REQUEST_MANAGE_PERMISSIONS)).length) return null;
  return dataScope.resolve(user, REQUEST_MANAGE_PERMISSIONS);
}

export async function requestTargetForOptions(dataScope: DataScopeService, user: AuthenticatedUser, targetId?: string) {
  const employeeId = user.account?.employeeId;
  if (!employeeId) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự.");
  if (!targetId || targetId === employeeId) return employeeId;
  const scope = await requestCreationScope(dataScope, user);
  if (!scope) throw new ForbiddenException("Bạn chưa có quyền tạo hộ đơn từ.");
  await dataScope.assertEmployeeInScope(scope, targetId);
  return targetId;
}
