"use server";

import { getAccountActivity, getAccountActivityPermissions } from "@/lib/account-access-api";

// "Xem thêm" and "Phân quyền: Chi tiết" in the account's Lịch sử hoạt động. Null means it failed.
export async function loadAccountActivityAction(accountId: string, before: string) {
  return getAccountActivity(accountId, before).catch(() => null);
}

export async function loadActivityPermissionsAction(accountId: string, auditId: string) {
  return getAccountActivityPermissions(accountId, auditId).catch(() => null);
}
