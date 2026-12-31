"use server";

import { revalidatePath } from "next/cache";
import {
  activateAccount,
  archivePermissionGroup,
  closeAccount,
  createAccount,
  createPermissionGroup,
  deletePermissionGroup,
  importAccounts,
  resendAccountInvite,
  restorePermissionGroup,
  updateAccount,
  updateAccountPermissionOverrides,
  updatePermissionGroup,
  type AccountImportPart,
  type AccountLifecycleStatus,
  type AccountMutationPayload,
  type AccountRole,
  type PermissionGroupMutationPayload,
  type PermissionOverride
} from "@/lib/account-access-api";
import { isDataScopeLevel } from "@/lib/data-scope";

export type AccountFormState = {
  ok: boolean;
  error?: string;
  message?: string;
};

export type GroupFormState = {
  ok: boolean;
  error?: string;
  message?: string;
};

const accountFormInitialError = "Không lưu được tài khoản. Hãy kiểm tra đăng nhập admin rồi thử lại.";
const groupFormInitialError = "Không lưu được nhóm quyền. Hãy kiểm tra đăng nhập admin rồi thử lại.";

function readAccountId(formData: FormData) {
  const accountId = formData.get("accountId");

  if (typeof accountId !== "string" || accountId.length === 0) {
    throw new Error("Missing account id");
  }

  return accountId;
}

function readOptionalString(formData: FormData, key: string) {
  const value = formData.get(key);

  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed !== "none" ? trimmed : undefined;
}

function readNullableString(formData: FormData, key: string) {
  return readOptionalString(formData, key) ?? null;
}

function readRequiredString(formData: FormData, key: string) {
  const value = readOptionalString(formData, key);

  if (!value) {
    throw new Error(`Missing ${key}`);
  }

  return value;
}

function readBoolean(formData: FormData, key: string) {
  return formData.get(key) === "on";
}

function readCustomPermissionKeys(formData: FormData) {
  return formData
    .getAll("customPermissionKeys")
    .filter((value): value is string => typeof value === "string" && value.length > 0);
}

// The account edit form posts the overrides it computed against the selected group as JSON
// (AU-11). Absent: the form did not touch permissions.
function readPermissionOverrides(formData: FormData) {
  const raw = formData.get("permissionOverrides");
  if (typeof raw !== "string" || raw.length === 0) return null;

  const parsed = JSON.parse(raw) as unknown;
  const overrides = (Array.isArray(parsed) ? parsed : []).filter(
    (item): item is PermissionOverride =>
      Boolean(item) && typeof item.key === "string" && (item.mode === "grant" || item.mode === "revoke") && (item.scope === undefined || isDataScopeLevel(item.scope))
  );

  return {
    enabled: readBoolean(formData, "customPermissionsEnabled"),
    overrides,
    note: readNullableString(formData, "customPermissionNote")
  };
}

function readPermissionKeys(formData: FormData) {
  return formData
    .getAll("permissionKeys")
    .filter((value): value is string => typeof value === "string" && value.length > 0);
}

function readAccountPayload(
  formData: FormData,
  options: { includeProvisionPolicy?: boolean } = {}
): Required<Pick<AccountMutationPayload, "displayName">> & AccountMutationPayload {
  const customPermissionKeys = readCustomPermissionKeys(formData);

  return {
    autoUsername: options.includeProvisionPolicy ? readBoolean(formData, "autoUsername") : undefined,
    randomPassword: options.includeProvisionPolicy ? readBoolean(formData, "randomPassword") : undefined,
    activationDate: options.includeProvisionPolicy ? readOptionalString(formData, "activationDate") : undefined,
    username: readOptionalString(formData, "username"),
    initialPassword: readOptionalString(formData, "initialPassword"),
    requirePasswordChange: options.includeProvisionPolicy ? readBoolean(formData, "requirePasswordChange") : undefined,
    sendInviteEmail: options.includeProvisionPolicy ? readBoolean(formData, "sendInviteEmail") : undefined,
    // AU-05: activation has no email field in 1Office; the profile's email is sent when it exists.
    email: readOptionalString(formData, "email"),
    displayName: readRequiredString(formData, "displayName"),
    adminRole: readRequiredString(formData, "adminRole") as AccountRole,
    accountStatus: readRequiredString(formData, "accountStatus") as AccountLifecycleStatus,
    permissionGroupId: readOptionalString(formData, "permissionGroupId"),
    employeeId: readOptionalString(formData, "employeeId"),
    customPermissionKeys,
    customPermissionNote: readNullableString(formData, "customPermissionNote")
  };
}

// The group form posts one JSON object for the scopes chosen in its dropdowns; the API validates
// levels and keeps stored scopes for keys that are not sent.
function readPermissionScopes(formData: FormData) {
  const raw = formData.get("permissionScopes");

  if (typeof raw !== "string" || raw.length === 0) {
    return undefined;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as PermissionGroupMutationPayload["permissionScopes"])
      : undefined;
  } catch {
    return undefined;
  }
}

function readGroupPayload(formData: FormData): PermissionGroupMutationPayload {
  return {
    name: readRequiredString(formData, "name"),
    description: readRequiredString(formData, "description"),
    roleScope: readRequiredString(formData, "roleScope") as AccountRole,
    permissionKeys: readPermissionKeys(formData),
    permissionScopes: readPermissionScopes(formData)
  };
}

export async function activateAccountAction(formData: FormData) {
  await activateAccount(readAccountId(formData));
  revalidatePath("/admin/settings/accounts");
}

export async function closeAccountAction(formData: FormData) {
  await closeAccount(readAccountId(formData));
  revalidatePath("/admin/settings/accounts");
}

export async function resendAccountInviteAction(_state: AccountFormState, formData: FormData): Promise<AccountFormState> {
  try {
    await resendAccountInvite(readAccountId(formData));
    revalidatePath("/admin/settings/accounts");

    return {
      ok: true,
      message: "Đã gửi yêu cầu invite/reset password."
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : accountFormInitialError
    };
  }
}

export async function createAccountAction(_state: AccountFormState, formData: FormData): Promise<AccountFormState> {
  try {
    const account = await createAccount(readAccountPayload(formData, { includeProvisionPolicy: true }));
    revalidatePath("/admin/settings/accounts");
    revalidatePath("/apps/personnel-profile-profile");
    revalidatePath("/user");

    const message = account.status === "pending_activation" || account.accountStatus === "pending_activation"
      ? `Đã tạo tài khoản ${account.username ?? account.email}, chờ đến ngày kích hoạt.`
      : account.inviteEmailRequested && !account.inviteSentAt && !account.email
        ? `Đã kích hoạt tài khoản ${account.username}. ${account.contact?.email ? "Email trong hồ sơ đang thuộc tài khoản khác" : "Hồ sơ chưa có email"} nên chưa gửi thông tin đăng nhập.`
      : account.inviteEmailRequested && !account.inviteSentAt
        ? `Đã kích hoạt tài khoản ${account.username ?? account.email}. Chưa gửi được email đăng nhập; kiểm tra SMTP hoặc gửi lại thư mời trong chi tiết tài khoản.`
        : account.inviteSentAt ? `Đã kích hoạt tài khoản ${account.username ?? account.email} và gửi email đăng nhập.` : `Đã kích hoạt tài khoản ${account.username ?? account.email}.`;
    return { ok: true, message };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : accountFormInitialError
    };
  }
}

// One part of an Excel file; the caller passes the returned job with the next part.
export async function importAccountsAction(part: AccountImportPart): Promise<{ ok: true; job: string } | { ok: false; error: string }> {
  try {
    const { job } = await importAccounts(part);
    revalidatePath("/admin/settings/accounts");
    revalidatePath("/apps/personnel-profile-profile");
    return { ok: true, job };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : accountFormInitialError };
  }
}

export async function updateAccountAction(_state: AccountFormState, formData: FormData): Promise<AccountFormState> {
  try {
    const accountId = readAccountId(formData);
    // Custom permissions go through the overrides endpoint below (grant + revoke + scope); the
    // legacy customPermissionKeys field would only add keys and reset the overrides switch.
    const payload: AccountMutationPayload = readAccountPayload(formData);
    delete payload.customPermissionKeys;
    delete payload.customPermissionNote;

    await updateAccount(accountId, {
      ...payload,
      permissionGroupId: readNullableString(formData, "permissionGroupId")
    });

    const overrides = readPermissionOverrides(formData);
    if (overrides) {
      await updateAccountPermissionOverrides(accountId, overrides);
    }
    revalidatePath("/admin/settings/accounts");
    revalidatePath(`/admin/settings/accounts/${accountId}`);

    return {
      ok: true,
      message: "Đã cập nhật tài khoản."
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : accountFormInitialError
    };
  }
}

export async function bulkUpdateAccountGroupAction(
  _state: AccountFormState,
  formData: FormData
): Promise<AccountFormState> {
  try {
    const accountIds = formData
      .getAll("accountIds")
      .filter((value): value is string => typeof value === "string" && value.length > 0);
    const permissionGroupId = readRequiredString(formData, "permissionGroupId");

    if (accountIds.length === 0) {
      throw new Error("Chưa chọn tài khoản cần đổi nhóm.");
    }

    await Promise.all(
      accountIds.map((accountId) =>
        updateAccount(accountId, {
          permissionGroupId,
          customPermissionKeys: [],
          customPermissionNote: null
        })
      )
    );

    revalidatePath("/admin/settings/accounts");
    accountIds.forEach((accountId) => revalidatePath(`/admin/settings/accounts/${accountId}`));

    return {
      ok: true,
      message: `Đã cập nhật nhóm cho ${accountIds.length} tài khoản.`
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : accountFormInitialError
    };
  }
}

export async function createPermissionGroupAction(_state: GroupFormState, formData: FormData): Promise<GroupFormState> {
  try {
    await createPermissionGroup(readGroupPayload(formData));
    revalidatePath("/admin/settings/accounts");
    revalidatePath("/admin/settings/accounts/groups");

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : groupFormInitialError
    };
  }
}

export async function updatePermissionGroupAction(_state: GroupFormState, formData: FormData): Promise<GroupFormState> {
  try {
    const groupId = readRequiredString(formData, "groupId");

    await updatePermissionGroup(groupId, readGroupPayload(formData));
    revalidatePath("/admin/settings/accounts");
    revalidatePath("/admin/settings/accounts/groups");

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : groupFormInitialError
    };
  }
}

export async function archivePermissionGroupAction(formData: FormData) {
  const groupId = readRequiredString(formData, "groupId");

  await archivePermissionGroup(groupId);
  revalidatePath("/admin/settings/accounts");
  revalidatePath("/admin/settings/accounts/groups");
}

export async function restorePermissionGroupAction(formData: FormData) {
  const groupId = readRequiredString(formData, "groupId");

  await restorePermissionGroup(groupId);
  revalidatePath("/admin/settings/accounts");
  revalidatePath("/admin/settings/accounts/groups");
}

async function mutatePermissionGroups(
  groupIds: string[],
  operation: "archive" | "delete"
): Promise<GroupFormState> {
  const results = await Promise.allSettled(
    groupIds.map((groupId) =>
      operation === "archive"
        ? archivePermissionGroup(groupId)
        : deletePermissionGroup(groupId)
    )
  );
  const failed = results.filter((result): result is PromiseRejectedResult => result.status === "rejected");
  const successCount = results.length - failed.length;

  revalidatePath("/admin/settings/accounts");
  revalidatePath("/admin/settings/accounts/groups");

  if (failed.length > 0) {
    const reasons = Array.from(
      new Set(
        failed.map((result) =>
          result.reason instanceof Error ? result.reason.message : "Không thể xử lý nhóm đã chọn."
        )
      )
    );

    return {
      ok: false,
      error: `${successCount}/${results.length} nhóm đã xử lý. ${reasons.join(" ")}`
    };
  }

  return {
    ok: true,
    message: operation === "archive"
      ? `Đã đóng ${successCount} nhóm.`
      : `Đã xóa ${successCount} nhóm.`
  };
}

export async function bulkArchivePermissionGroupsAction(
  _state: GroupFormState,
  formData: FormData
): Promise<GroupFormState> {
  const groupIds = formData
    .getAll("groupIds")
    .filter((value): value is string => typeof value === "string" && value.length > 0);

  return groupIds.length > 0
    ? mutatePermissionGroups(groupIds, "archive")
    : { ok: false, error: "Chưa chọn nhóm cần đóng." };
}

export async function bulkDeletePermissionGroupsAction(
  _state: GroupFormState,
  formData: FormData
): Promise<GroupFormState> {
  const groupIds = formData
    .getAll("groupIds")
    .filter((value): value is string => typeof value === "string" && value.length > 0);

  return groupIds.length > 0
    ? mutatePermissionGroups(groupIds, "delete")
    : { ok: false, error: "Chưa chọn nhóm cần xóa." };
}
