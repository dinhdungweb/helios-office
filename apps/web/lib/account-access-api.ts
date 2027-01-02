import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import { clientOriginHeaders } from "@/lib/client-origin";
import { isDataScopeLevel, type DataScopeLevel } from "@/lib/data-scope";

export type { DataScopeLevel } from "@/lib/data-scope";

export type AccountRole = "system_admin" | "user";
export type AccountLifecycleStatus = "pending_activation" | "active" | "closed";
export type PermissionGroupStatus = "active" | "archived";

export type AccountAccessSummary = {
  totalAccounts: number;
  activeAccounts: number;
  pendingActivation: number;
  closedAccounts: number;
  systemAdmins: number;
  customizedAccounts: number;
};

export type AccountPermission = {
  key: string;
  category: string;
  label: string;
  description?: string | null;
  adminOnly: boolean;
  // Limited by data scope; see docs/design/data-scope.md.
  scopable?: boolean;
  sortOrder?: number;
};

export type LicensePlan = "standard" | "professional" | "enterprise";
export type GroupPerson = { accountId: string | null; name: string; avatarUrl: string | null };

export type PermissionGroup = {
  /** At most one group; offered first when an account is activated. */
  isDefault: boolean;
  activeAccounts: number;
  lockedAccounts: number;
  deletable: boolean;
  /** Null for the groups that came with the system. */
  createdBy: GroupPerson | null;
  updatedBy: GroupPerson | null;
  createdAt: string | null;
  updatedAt: string | null;
  id: string;
  name: string;
  summary: string;
  role: AccountRole;
  licensePlan?: LicensePlan;
  status: PermissionGroupStatus;
  archivedAt?: string | null;
  memberCount: number;
  permissionKeys: string[];
  permissionScopes: Record<string, DataScopeLevel>;
};

export type AccountProvisionEmployee = {
  id: string;
  code: string;
  name: string;
  title: string;
  department: string;
  accountEmail?: string | null;
  email?: string | null;
  createdAt?: string;
};

export type AccountContact = {
  email: string | null;
  phone: string | null;
  hometown: string | null;
  birthDate: string | null;
};

export type ManagedUserAccount = {
  /** Read from the employee profile, like 1Office. `email` below is the address the account itself uses. */
  contact: AccountContact;
  username?: string | null;
  activationScheduledAt?: string | null;
  id: string;
  employeeCode?: string;
  name: string;
  email: string | null;
  avatar: string;
  title: string;
  department: string;
  role: AccountRole;
  groupId: string | null;
  status: AccountLifecycleStatus;
  customPermissionKeys: string[];
  effectivePermissionKeys: string[];
  customPermissionNote?: string | null;
  passwordResetRequired: boolean;
  inviteEmailRequested: boolean;
  temporaryPasswordIssuedAt?: string | null;
  inviteSentAt?: string | null;
  createdAt?: string | null;
  activatedAt?: string | null;
  closedAt?: string | null;
};

export type AccountAccessData = {
  summary: AccountAccessSummary;
  accounts: ManagedUserAccount[];
  permissions: AccountPermission[];
  groups: PermissionGroup[];
  availableEmployees: AccountProvisionEmployee[];
  source: "api" | "unavailable";
  error?: string;
};

export type AccountMutationPayload = {
  autoUsername?: boolean;
  randomPassword?: boolean;
  activationDate?: string;
  username?: string;
  initialPassword?: string;
  requirePasswordChange?: boolean;
  sendInviteEmail?: boolean;
  email?: string;
  displayName?: string;
  adminRole?: AccountRole;
  accountStatus?: AccountLifecycleStatus;
  permissionGroupId?: string | null;
  employeeId?: string | null;
  customPermissionKeys?: string[];
  customPermissionNote?: string | null;
};

export type PermissionGroupMutationPayload = {
  name: string;
  description: string;
  roleScope?: AccountRole;
  permissionKeys?: string[];
  permissionScopes?: Record<string, DataScopeLevel>;
  licensePlan?: LicensePlan;
  isDefault?: boolean;
};

type ApiPermission = {
  key: string;
  category: string;
  label: string;
  description?: string | null;
  adminOnly: boolean;
  scopable?: boolean;
  sortOrder?: number;
};

type ApiPermissionGroup = Partial<Pick<PermissionGroup,
  "isDefault" | "activeAccounts" | "lockedAccounts" | "deletable" | "createdBy" | "updatedBy" | "createdAt" | "updatedAt">> & {
  id: string;
  name: string;
  description?: string;
  roleScope?: AccountRole;
  licensePlan?: PermissionGroup["licensePlan"];
  status?: PermissionGroupStatus;
  archivedAt?: string | null;
  memberCount?: number;
  permissionKeys?: string[];
  permissionScopes?: Record<string, string>;
};

type ApiAccount = {
  contact?: AccountContact;
  username?: string | null;
  activationScheduledAt?: string | null;
  id: string;
  email: string | null;
  displayName: string;
  role?: AccountRole;
  adminRole?: AccountRole;
  status?: AccountLifecycleStatus;
  accountStatus?: AccountLifecycleStatus;
  groupId?: string | null;
  permissionGroupId?: string | null;
  customPermissionKeys?: string[];
  effectivePermissionKeys?: string[];
  customPermissionNote?: string | null;
  passwordResetRequired?: boolean;
  inviteEmailRequested?: boolean;
  temporaryPasswordIssuedAt?: string | null;
  inviteSentAt?: string | null;
  createdAt?: string | null;
  activatedAt?: string | null;
  closedAt?: string | null;
  employee?: {
    code?: string;
    title?: string;
    department?: string;
  } | null;
};



const emptySummary: AccountAccessSummary = {
  totalAccounts: 0,
  activeAccounts: 0,
  pendingActivation: 0,
  closedAccounts: 0,
  systemAdmins: 0,
  customizedAccounts: 0
};

function apiBaseUrl() {
  return getApiBaseUrl();
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.method && init.method !== "GET") {
    for (const [name, value] of Object.entries(await clientOriginHeaders())) headers.set(name, value);
  }

  const accessToken = await getSessionAccessToken();

  if (accessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const response = await fetch(`${apiBaseUrl()}${path}`, {
    ...init,
    headers,
    cache: "no-store"
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Bạn cần đăng nhập bằng tài khoản admin để thực hiện thao tác này.");
    }

    if (response.status === 403) {
      throw new Error("Tài khoản hiện tại không có quyền quản trị hệ thống.");
    }

    const errorBody = await response.json().catch(() => null) as { message?: string | string[] } | null;
    const message = Array.isArray(errorBody?.message) ? errorBody.message.join(". ") : errorBody?.message;

    throw new Error(message || `${path} returned ${response.status}`);
  }

  return response.json() as Promise<T>;
}

async function fetchJson<T>(path: string): Promise<T> {
  return requestJson<T>(path);
}

function toAccountRole(value: string | undefined): AccountRole {
  return value === "system_admin" ? "system_admin" : "user";
}

function toLifecycleStatus(value: string | undefined): AccountLifecycleStatus {
  if (value === "active" || value === "closed") {
    return value;
  }

  return "pending_activation";
}

function initialsFromName(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function formatDate(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric"
  }).format(new Date(value));
}

function normalizeGroup(group: ApiPermissionGroup): PermissionGroup {
  return {
    isDefault: group.isDefault ?? false,
    activeAccounts: group.activeAccounts ?? 0,
    lockedAccounts: group.lockedAccounts ?? 0,
    deletable: group.deletable ?? false,
    createdBy: group.createdBy ?? null,
    updatedBy: group.updatedBy ?? null,
    createdAt: group.createdAt ?? null,
    updatedAt: group.updatedAt ?? null,
    id: group.id,
    name: group.name,
    summary: group.description ?? "Chua co mo ta.",
    role: toAccountRole(group.roleScope),
    licensePlan: group.licensePlan,
    status: group.status === "archived" ? "archived" : "active",
    archivedAt: group.archivedAt ?? null,
    memberCount: group.memberCount ?? 0,
    permissionKeys: group.permissionKeys ?? [],
    permissionScopes: Object.fromEntries(
      Object.entries(group.permissionScopes ?? {}).filter((entry): entry is [string, DataScopeLevel] => isDataScopeLevel(entry[1]))
    )
  };
}

function normalizeAccount(account: ApiAccount): ManagedUserAccount {
  const role = toAccountRole(account.role ?? account.adminRole);
  const isSystemAdmin = role === "system_admin";
  const name = isSystemAdmin ? "Admin" : account.displayName;

  return {
    id: account.id,
    contact: {
      email: account.email ?? account.contact?.email ?? null,
      phone: account.contact?.phone ?? null,
      hometown: account.contact?.hometown ?? null,
      birthDate: account.contact?.birthDate?.replace(/^(\d{4})-(\d{2})-(\d{2}).*$/, "$3/$2/$1") ?? null
    },
    username: account.username,
    activationScheduledAt: account.activationScheduledAt,
    employeeCode: isSystemAdmin ? undefined : account.employee?.code,
    name,
    email: account.email,
    avatar: initialsFromName(name),
    title: isSystemAdmin ? "--" : account.employee?.title ?? "Chua gan nhan su",
    department: isSystemAdmin ? "--" : account.employee?.department ?? "Chua gan phong ban",
    role,
    groupId: isSystemAdmin ? null : account.groupId ?? account.permissionGroupId ?? null,
    status: toLifecycleStatus(account.status ?? account.accountStatus),
    customPermissionKeys: isSystemAdmin ? [] : account.customPermissionKeys ?? [],
    effectivePermissionKeys: account.effectivePermissionKeys ?? [],
    customPermissionNote: isSystemAdmin ? null : account.customPermissionNote,
    passwordResetRequired: Boolean(account.passwordResetRequired),
    inviteEmailRequested: Boolean(account.inviteEmailRequested),
    temporaryPasswordIssuedAt: formatDate(account.temporaryPasswordIssuedAt),
    inviteSentAt: formatDate(account.inviteSentAt),
    createdAt: formatDate(account.createdAt),
    activatedAt: formatDate(account.activatedAt),
    closedAt: formatDate(account.closedAt)
  };
}


export async function getAccountAccessData(): Promise<AccountAccessData> {
  try {
    const [summary, accounts, groups, permissions, employees] = await Promise.all([
      fetchJson<AccountAccessSummary>("/account-access/summary"),
      fetchJson<ApiAccount[]>("/account-access/accounts"),
      fetchJson<ApiPermissionGroup[]>("/account-access/groups"),
      fetchJson<ApiPermission[]>("/account-access/permissions"),
      fetchJson<AccountProvisionEmployee[]>("/account-access/unprovisioned-employees")
    ]);

    return {
      summary,
      accounts: accounts.map(normalizeAccount),
      groups: groups.map(normalizeGroup),
      permissions,
      availableEmployees: employees,
      source: "api"
    };
  } catch (error) {
    return {
      summary: emptySummary,
      accounts: [],
      groups: [],
      permissions: [],
      availableEmployees: [],
      source: "unavailable",
      error: error instanceof Error ? error.message : "Cannot reach account access API"
    };
  }
}

export async function activateAccount(accountId: string) {
  return requestJson<unknown>(`/account-access/accounts/${accountId}/activate`, {
    method: "POST"
  });
}

export async function closeAccount(accountId: string) {
  return requestJson<unknown>(`/account-access/accounts/${accountId}/close`, {
    method: "POST"
  });
}

export async function resendAccountInvite(accountId: string) {
  return requestJson<unknown>(`/account-access/accounts/${accountId}/resend-invite`, {
    method: "POST"
  });
}

export async function createAccount(
  payload: Required<Pick<AccountMutationPayload, "displayName">> & AccountMutationPayload
) {
  return requestJson<ApiAccount>("/account-access/accounts", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export type AccountImportPart = {
  job?: string;
  permissionGroupId: string;
  randomPassword: boolean;
  sendInviteEmail: boolean;
  password?: string;
  rows: { username: string; employee: string }[];
};

export type AccountImportResult = {
  job: string;
  name: string;
  started: string;
  ended: string;
  success: number;
  total: number;
  rows: { username: string; employee: string; errors: string[] }[];
};

export async function importAccounts(part: AccountImportPart) {
  return requestJson<{ job: string }>("/account-access/accounts/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(part)
  });
}

export async function getAccountImport(job: string) {
  return requestJson<AccountImportResult>(`/account-access/accounts/import/${encodeURIComponent(job)}`);
}

export async function updateAccount(accountId: string, payload: AccountMutationPayload) {
  return requestJson<unknown>(`/account-access/accounts/${accountId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export async function createPermissionGroup(payload: PermissionGroupMutationPayload) {
  return requestJson<unknown>("/account-access/groups", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export async function updatePermissionGroup(groupId: string, payload: PermissionGroupMutationPayload) {
  return requestJson<unknown>(`/account-access/groups/${groupId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export async function archivePermissionGroup(groupId: string) {
  return requestJson<unknown>(`/account-access/groups/${groupId}/archive`, {
    method: "POST"
  });
}

export async function restorePermissionGroup(groupId: string) {
  return requestJson<unknown>(`/account-access/groups/${groupId}/restore`, {
    method: "POST"
  });
}

export async function deletePermissionGroup(groupId: string) {
  return requestJson<unknown>(`/account-access/groups/${groupId}`, {
    method: "DELETE"
  });
}

export type PermissionGroupSnapshot = { name: string; licensePlan: string; isDefault: boolean; permissionKeys: string[]; permissionScopes: Record<string, string> };
export type PermissionGroupHistory = {
  entries: { id: string; action: string; createdAt: string; actor: GroupPerson | null; before: PermissionGroupSnapshot | null; after: PermissionGroupSnapshot | null }[];
  nextPage: number | null;
};

export async function getPermissionGroupHistory(groupId: string, query: Record<string, string>) {
  const [history, permissions] = await Promise.all([
    requestJson<PermissionGroupHistory>(`/account-access/groups/${encodeURIComponent(groupId)}/history?${new URLSearchParams(query)}`),
    fetchJson<ApiPermission[]>("/account-access/permissions")
  ]);
  return { history, permissions };
}

// AU-11: permissions an account gets on top of its group ("grant", optionally re-scoped) or loses
// ("revoke"). Keys not listed follow the group.
export type PermissionOverride = { key: string; mode: "grant" | "revoke"; scope?: DataScopeLevel };

export type AccountPermissionOverrides = {
  accountId: string;
  enabled: boolean;
  note: string | null;
  overrides: PermissionOverride[];
};

// AU-12: what the account can actually do — group ± overrides, with the data scope of each key.
export type EffectivePermissionGrant = {
  key: string;
  scopable: boolean;
  scope: string;
  sources: Array<"group" | "custom" | "system_admin">;
};

export type AccountActivityEntry = {
  id: string;
  auditId: string;
  actor: { name: string; avatarUrl: string | null };
  action: string;
  createdAt: string;
  lines: Array<{ label: string; strong?: string }>;
  hasPermissions: boolean;
  ipAddress: string | null;
  userAgent: string | null;
};

export type AccountActivityPage = { items: AccountActivityEntry[]; nextCursor: string | null };

export function getAccountActivity(accountId: string, before?: string) {
  return requestJson<AccountActivityPage>(
    `/account-access/accounts/${encodeURIComponent(accountId)}/activity${before ? `?before=${encodeURIComponent(before)}` : ""}`
  );
}

export async function getAccountActivityPermissions(accountId: string, auditId: string) {
  const result = await requestJson<{ grants: EffectivePermissionGrant[] }>(
    `/account-access/accounts/${encodeURIComponent(accountId)}/activity/${encodeURIComponent(auditId)}/permissions`
  );
  return result.grants;
}

export async function getAccountEffectivePermissions(accountId: string) {
  const result = await requestJson<{ accountId: string; grants: EffectivePermissionGrant[] }>(
    `/account-access/accounts/${encodeURIComponent(accountId)}/effective-permissions`
  );
  return result.grants;
}

export async function getAccountPermissionOverrides(accountId: string) {
  return requestJson<AccountPermissionOverrides>(`/account-access/accounts/${encodeURIComponent(accountId)}/permission-overrides`);
}

export async function updateAccountPermissionOverrides(
  accountId: string,
  payload: { enabled: boolean; overrides: PermissionOverride[]; note?: string | null }
) {
  return requestJson<AccountPermissionOverrides>(`/account-access/accounts/${encodeURIComponent(accountId)}/permission-overrides`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
}

export async function getAccountProvisionOptions() {
  const [employees, groups, permissions] = await Promise.all([
    fetchJson<AccountProvisionEmployee[]>("/account-access/unprovisioned-employees"),
    fetchJson<ApiPermissionGroup[]>("/account-access/groups"),
    fetchJson<ApiPermission[]>("/account-access/permissions")
  ]);
  return { employees, groups: groups.map(normalizeGroup), permissions };
}
