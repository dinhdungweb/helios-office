import { generateTemporaryPassword } from "./account-password.service";
import { activationInstant, profileContact, usernameBase } from "./account-provisioning.utils";
import { redactDeep } from "../employees/employee-redaction";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AccountLifecycleStatus, PermissionGroupStatus, Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { parseScopeMap, type ScopeLevel } from "../../common/data-scope/data-scope.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AdminSettingsService } from "../admin-settings/admin-settings.service";
import { KeycloakAdminService } from "../auth/keycloak-admin.service";
import { accountPermissionCatalog } from "../../common/mock-data";
import {
  CreatePermissionDefinitionDto,
  CreatePermissionGroupDto,
  CreateUserAccountDto,
  UpdatePermissionDefinitionDto,
  UpdatePermissionGroupDto,
  UpdatePermissionOverridesDto,
  UpdateUserAccountDto,
  type PermissionOverrideMode
} from "./account-access.dto";
import {
  buildPermissionGroupIdBase,
  buildPermissionGroupIdCandidate,
  resolveCustomPermissionKeys,
  resolveEffectivePermissionKeys
} from "./account-access.utils";

const OVERRIDE_ACCOUNT_SELECT = {
  id: true,
  adminRole: true,
  customPermissionsEnabled: true,
  customPermissions: true,
  customRevokedPermissions: true,
  customPermissionScopes: true,
  customPermissionNote: true,
  permissionGroup: { select: { id: true, name: true, status: true, permissions: true, permissionScopes: true } }
} satisfies Prisma.UserAccountSelect;

type OverrideAccount = Prisma.UserAccountGetPayload<{ select: typeof OVERRIDE_ACCOUNT_SELECT }>;

type AccountWithRelations = Prisma.UserAccountGetPayload<{
  include: {
    employee: {
      include: {
        department: true;
      };
    };
    permissionGroup: true;
  };
}>;

type PermissionGroupRecord = Prisma.PermissionGroupGetPayload<{}> & {
  _count?: {
    accounts: number;
  };
};

type PermissionCatalogItem = {
  key: string;
  category: string;
  label: string;
  description: string | null;
  adminOnly: boolean;
  // Limited by data scope (docs/design/data-scope.md); absent for the built-in fallback catalog.
  scopable?: boolean;
  sortOrder: number;
};

const internalPermissionGroupIds = new Set(["grp-system-admin"]);

export const protectedPermissionGroupIds = new Set(["grp-directors", "grp-employees", "grp-managers"]);

@Injectable()
export class AccountAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly keycloakAdmin: KeycloakAdminService,
    private readonly config: ConfigService,
    private readonly adminSettings: AdminSettingsService,
    private readonly audit: AuditService
  ) {}

  async findSummary() {
    const accounts = await this.prisma.userAccount.findMany();

    return {
      totalAccounts: accounts.length,
      activeAccounts: accounts.filter((account) => account.accountStatus === "active").length,
      pendingActivation: accounts.filter((account) => account.accountStatus === "pending_activation").length,
      closedAccounts: accounts.filter((account) => account.accountStatus === "closed").length,
      systemAdmins: accounts.filter((account) => account.adminRole === "system_admin").length,
      customizedAccounts: accounts.filter((account) => account.customPermissionsEnabled).length
    };
  }

  async findUnprovisionedEmployees() {
    const employees = await this.prisma.employee.findMany({
      where: { userAccountId: null, status: { not: "resigned" } },
      select: { id: true, code: true, fullName: true, title: true, jobTitle: { select: { name: true } }, workEmail: true, profileData: true, createdAt: true, department: { select: { name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }]
    });
    return employees.map(({ fullName, department, workEmail, profileData, jobTitle, ...employee }) => ({
      ...employee, title: jobTitle?.name ?? employee.title, name: fullName, department: department.name, email: profileContact({ workEmail, profileData }).email
    }));
  }

  async activateDueAccounts(now = new Date()) {
    const due = await this.prisma.userAccount.findMany({
      where: { accountStatus: "pending_activation", activationScheduledAt: { lte: now } },
      select: { id: true }, take: 100, orderBy: { activationScheduledAt: "asc" }
    });
    let activated = 0;
    let failed = 0;
    for (const account of due) {
      // One identity-provider failure must not prevent other employees from being activated.
      try {
        await this.activateAccount(account.id);
        activated++;
      } catch {
        failed++;
      }
    }
    return { activated, failed };
  }

  async findAccounts() {
    const [accounts, permissionCatalog] = await Promise.all([
      this.prisma.userAccount.findMany({
        include: {
          employee: {
            include: {
              department: true
            }
          },
          permissionGroup: true
        },
        orderBy: [{ accountStatus: "asc" }, { displayName: "asc" }]
      }),
      this.findPermissionCatalog()
    ]);

    return accounts.map((account) => this.resolveAccount(account, permissionCatalog));
  }

  async findOne(id: string) {
    const [account, permissionCatalog] = await Promise.all([
      this.prisma.userAccount.findUnique({
        where: { id },
        include: {
          employee: {
            include: {
              department: true
            }
          },
          permissionGroup: true
        },
      }),
      this.findPermissionCatalog()
    ]);

    if (!account) {
      throw new NotFoundException(`Account ${id} was not found`);
    }

    return this.resolveAccount(account, permissionCatalog);
  }

  // AU-11: what the account changes relative to its group. Effective result: grantsFor().
  async findPermissionOverrides(id: string) {
    return this.toPermissionOverridesView(await this.findOverrideAccount(id));
  }

  // Replaces every stored override. Revokes win over the group and over grants; a grant's scope
  // replaces the group's scope for that key.
  async updatePermissionOverrides(id: string, dto: UpdatePermissionOverridesDto, actorId?: string) {
    const before = await this.findOverrideAccount(id);

    if (before.adminRole === "system_admin") {
      throw new BadRequestException("System admins hold every permission; overrides do not apply");
    }

    const keys = dto.overrides.map((override) => override.key);
    const duplicates = keys.filter((key, index) => keys.indexOf(key) !== index);
    if (duplicates.length > 0) {
      throw new BadRequestException(`Each permission may appear once: ${[...new Set(duplicates)].join(", ")}`);
    }
    await this.assertKnownPermissionKeys(keys);

    const scopable = new Set(
      (await this.prisma.permissionDefinition.findMany({ where: { key: { in: keys }, scopable: true }, select: { key: true } })).map(
        (definition) => definition.key
      )
    );
    const misplacedScopes = dto.overrides.filter((override) => override.scope && (override.mode === "revoke" || !scopable.has(override.key)));
    if (misplacedScopes.length > 0) {
      throw new BadRequestException(
        `A scope applies only to granted, scopable permissions: ${misplacedScopes.map((override) => override.key).join(", ")}`
      );
    }

    const grants = dto.overrides.filter((override) => override.mode === "grant");
    const updated = await this.prisma.$transaction(async (tx) => {
      const account = await tx.userAccount.update({
        where: { id },
        data: {
          customPermissionsEnabled: dto.enabled,
          customPermissions: grants.map((override) => override.key),
          customRevokedPermissions: dto.overrides.filter((override) => override.mode === "revoke").map((override) => override.key),
          customPermissionScopes: Object.fromEntries(grants.flatMap((override) => (override.scope ? [[override.key, override.scope]] : []))),
          ...(dto.note !== undefined ? { customPermissionNote: dto.note } : {})
        },
        select: OVERRIDE_ACCOUNT_SELECT
      });

      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId,
          action: "account.permission_overrides.update",
          entityType: "UserAccount",
          entityId: id,
          beforeValue: this.toAuditJson(this.toPermissionOverridesView(before)),
          afterValue: this.toAuditJson(this.toPermissionOverridesView(account))
        }
      });

      return account;
    });

    return this.toPermissionOverridesView(updated);
  }

  async findGroups() {
    const [groups, permissionCatalog] = await Promise.all([
      this.prisma.permissionGroup.findMany({
        include: {
          _count: {
            select: {
              accounts: true
            }
          }
        },
        orderBy: [{ status: "asc" }, { name: "asc" }]
      }),
      this.findPermissionCatalog()
    ]);

    return groups
      .filter((group) => !internalPermissionGroupIds.has(group.id))
      .map((group) => this.resolvePermissionGroup(group, permissionCatalog));
  }

  async findPermissions() {
    return this.findPermissionCatalog();
  }

  async createPermissionDefinition(dto: CreatePermissionDefinitionDto, actorId?: string) {
    try {
      const permission = await this.prisma.permissionDefinition.create({
        data: {
          key: dto.key,
          category: dto.category,
          label: dto.label,
          description: dto.description,
          adminOnly: dto.adminOnly ?? false,
          sortOrder: dto.sortOrder ?? 0
        }
      });

      await this.writeCatalogAudit("permission_definition.create", permission.key, null, permission, actorId);

      return this.resolvePermissionDefinition(permission);
    } catch (error) {
      if (this.isUniqueConstraintOn(error, "key")) {
        throw new ConflictException(`Permission ${dto.key} already exists`);
      }

      throw error;
    }
  }

  async updatePermissionDefinition(key: string, dto: UpdatePermissionDefinitionDto, actorId?: string) {
    const before = await this.prisma.permissionDefinition.findUnique({
      where: { key }
    });

    if (!before) {
      throw new NotFoundException(`Permission ${key} was not found`);
    }

    const permission = await this.prisma.permissionDefinition.update({
      where: { key },
      data: {
        category: dto.category,
        label: dto.label,
        description: dto.description,
        adminOnly: dto.adminOnly,
        sortOrder: dto.sortOrder
      }
    });

    await this.writeCatalogAudit("permission_definition.update", permission.key, before, permission, actorId);

    return this.resolvePermissionDefinition(permission);
  }

  async deletePermissionDefinition(key: string, actorId?: string) {
    const before = await this.prisma.permissionDefinition.findUnique({
      where: { key }
    });

    if (!before) {
      throw new NotFoundException(`Permission ${key} was not found`);
    }

    const [groupsUsingPermission, customAccounts] = await Promise.all([
      this.prisma.permissionGroup.count({
        where: {
          permissions: {
            has: key
          }
        }
      }),
      this.prisma.userAccount.findMany({
        where: {
          customPermissionsEnabled: true
        },
        select: {
          id: true,
          customPermissions: true
        }
      })
    ]);
    const customAccountsUsingPermission = customAccounts.filter((account) =>
      resolveCustomPermissionKeys(account.customPermissions).includes(key)
    ).length;

    if (groupsUsingPermission > 0 || customAccountsUsingPermission > 0) {
      throw new ConflictException(
        `Permission ${key} is in use by ${groupsUsingPermission} group(s) and ${customAccountsUsingPermission} custom account override(s)`
      );
    }

    await this.prisma.permissionDefinition.delete({
      where: { key }
    });

    await this.writeCatalogAudit("permission_definition.delete", key, before, null, actorId);

    return { ok: true };
  }

  async createAccount(dto: CreateUserAccountDto, actorId?: string) {
    // AU-05: never replace the binding of an already provisioned employee.
    const employee = dto.employeeId ? await this.prisma.employee.findUnique({ where: { id: dto.employeeId } }) : null;
    if (dto.employeeId && !employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    if (employee?.userAccountId) throw new ConflictException("Nhân sự đã có tài khoản.");
    if (employee?.status === "resigned") throw new BadRequestException("Không thể cấp tài khoản cho nhân sự đã nghỉ việc.");
    const scheduledAt = dto.activationDate ? activationInstant(dto.activationDate) : null;
    const activationScheduledAt = scheduledAt && scheduledAt > new Date() ? scheduledAt : null;
    // AU-05: like 1Office, the activation form has no email; it comes from the profile. 1Office lets profiles
    // share an address, so a profile email held by another account leaves this one without email, not blocked.
    const requestedEmail = dto.email?.trim() || null;
    const profileEmail = requestedEmail ? null : profileContact(employee).email;
    const email = requestedEmail ?? (profileEmail && !(await this.isEmailTaken(profileEmail)) ? profileEmail : null);
    let username = dto.username?.trim().toLowerCase() || email?.toLowerCase() || "";
    if (dto.autoUsername) {
      if (!employee) throw new BadRequestException("Chọn nhân sự để tạo tên đăng nhập tự động.");
      const base = usernameBase(employee.fullName);
      let suffix = 0;
      while (await this.keycloakAdmin.findUserIdByLogin(suffix ? `${base}${suffix}` : base)) {
        if (++suffix > 1000) throw new ConflictException("Không tạo được tên đăng nhập. Hãy nhập tên khác.");
      }
      username = suffix ? `${base}${suffix}` : base;
    }
    if (!/^[a-z0-9][a-z0-9._@-]{1,79}$/.test(username)) throw new BadRequestException("Tên đăng nhập gồm 2–80 chữ cái, số hoặc các ký tự . _ @ -");
    const initialPassword = dto.randomPassword ? generateTemporaryPassword() : dto.initialPassword;
    const adminRole = dto.adminRole ?? "user";
    const isSystemAdmin = adminRole === "system_admin";
    const customPermissionKeys = isSystemAdmin ? [] : dto.customPermissionKeys ?? [];
    const permissionGroupId = isSystemAdmin ? null : dto.permissionGroupId;
    const accountStatus = activationScheduledAt ? AccountLifecycleStatus.pending_activation : dto.accountStatus ?? AccountLifecycleStatus.pending_activation;
    const requirePasswordChange = dto.requirePasswordChange ?? true;
    const sendInviteEmail = dto.sendInviteEmail ?? false;
    const temporaryPasswordIssuedAt = initialPassword ? new Date() : null;
    if (isSystemAdmin) {
      await this.assertSingleSystemAdmin();
    }
    await this.assertAssignablePermissionGroup(permissionGroupId);
    await this.assertKnownPermissionKeys(customPermissionKeys);

    if (requestedEmail && await this.findAccountByEmail(requestedEmail)) {
      throw new ConflictException("Email đã được dùng cho tài khoản khác.");
    }

    const provisionedUser = await this.keycloakAdmin.provisionUser({
      createOnly: true,
      email: email ?? undefined,
      displayName: dto.displayName,
      enabled: this.isKeycloakUserEnabled(accountStatus),
      initialPassword,
      temporaryPassword: Boolean(initialPassword && requirePasswordChange),
      requiredActions: requirePasswordChange ? ["UPDATE_PASSWORD"] : [],
      roles: [adminRole],
      username
    });
    const created = await this.prisma.$transaction(async (tx) => {
      const account = await tx.userAccount.create({
        data: {
          keycloakUserId: provisionedUser.id,
          username: provisionedUser.username,
          activationScheduledAt,
          email,
          displayName: dto.displayName,
          roles: [adminRole],
          adminRole,
          accountStatus,
          permissionGroupId,
          customPermissionsEnabled: customPermissionKeys.length > 0,
          customPermissions: customPermissionKeys,
          customPermissionNote: isSystemAdmin ? null : dto.customPermissionNote,
          passwordResetRequired: requirePasswordChange,
          temporaryPasswordIssuedAt,
          inviteEmailRequested: sendInviteEmail,
          activatedAt: accountStatus === AccountLifecycleStatus.active ? new Date() : null
        }
      });

      if (!isSystemAdmin && dto.employeeId) {
        const bound = await tx.employee.updateMany({
          where: { id: dto.employeeId, userAccountId: null },
          data: { userAccountId: account.id }
        });
        if (bound.count !== 1) throw new ConflictException("Nhân sự đã được cấp tài khoản. Hãy tải lại danh sách.");
      }

      await this.writeAudit(tx, "account.create", "UserAccount", account.id, null, account, actorId);

      return account;
    }).catch(async (error: unknown) => {
      // The identity is new (createOnly). Disable it if the binding/audit transaction failed.
      await this.keycloakAdmin.updateUser(provisionedUser.id, { enabled: false });
      throw error;
    });

    await this.deliverInviteIfReady(created.id, actorId);

    return this.findOne(created.id);
  }

  // Keycloak treats emails as case-insensitive, the database column does not.
  private findAccountByEmail(email: string) {
    return this.prisma.userAccount.findFirst({
      where: { email: { equals: email, mode: "insensitive" } }, select: { id: true }
    });
  }

  private async isEmailTaken(email: string) {
    return Boolean(await this.findAccountByEmail(email) || await this.keycloakAdmin.findUserIdByLogin(email));
  }

  async updateAccount(id: string, dto: UpdateUserAccountDto, actorId?: string) {
    const before = await this.prisma.userAccount.findUnique({
      where: { id },
      include: {
        employee: true
      }
    });

    if (!before) {
      throw new NotFoundException(`Account ${id} was not found`);
    }

    const nextAdminRole = dto.adminRole ?? before.adminRole;
    const isSystemAdmin = nextAdminRole === "system_admin";
    const nextPermissionGroupId = isSystemAdmin ? null : dto.permissionGroupId;

    if (isSystemAdmin) {
      await this.assertSingleSystemAdmin(id);
    }

    await this.assertAssignablePermissionGroup(nextPermissionGroupId);

    if (!isSystemAdmin && dto.customPermissionKeys !== undefined) {
      await this.assertKnownPermissionKeys(dto.customPermissionKeys);
    }

    const keycloakSync = await this.syncKeycloakBeforeUpdate(before, dto);

    const updated = await this.prisma.$transaction(async (tx) => {
      const data: Prisma.UserAccountUncheckedUpdateInput = {};

      if (keycloakSync?.userId) {
        data.keycloakUserId = keycloakSync.userId;
      }

      if (dto.email !== undefined) {
        data.email = dto.email;
      }

      if (dto.displayName !== undefined) {
        data.displayName = dto.displayName;
      }

      if (dto.adminRole !== undefined) {
        data.adminRole = dto.adminRole;
        data.roles = [dto.adminRole];
      }

      if (dto.accountStatus !== undefined) {
        data.accountStatus = dto.accountStatus;
        if (dto.accountStatus === AccountLifecycleStatus.active && !before.activatedAt) {
          data.activatedAt = new Date();
        }
        if (dto.accountStatus === AccountLifecycleStatus.closed && !before.closedAt) {
          data.closedAt = new Date();
        }
      }

      if (dto.permissionGroupId !== undefined) {
        data.permissionGroupId = dto.permissionGroupId;
      }

      if (isSystemAdmin) {
        data.permissionGroupId = null;
        data.customPermissions = [];
        data.customRevokedPermissions = [];
        data.customPermissionScopes = {};
        data.customPermissionsEnabled = false;
        data.customPermissionNote = null;
      }

      if (!isSystemAdmin && dto.customPermissionKeys !== undefined) {
        data.customPermissions = dto.customPermissionKeys;
        data.customPermissionsEnabled = dto.customPermissionsEnabled ?? dto.customPermissionKeys.length > 0;
      } else if (!isSystemAdmin && dto.customPermissionsEnabled !== undefined) {
        data.customPermissionsEnabled = dto.customPermissionsEnabled;
      }

      if (!isSystemAdmin && dto.customPermissionNote !== undefined) {
        data.customPermissionNote = dto.customPermissionNote;
      }

      const account = await tx.userAccount.update({
        where: { id },
        data
      });

      if (isSystemAdmin) {
        if (before.employee) {
          await tx.employee.update({
            where: { id: before.employee.id },
            data: { userAccountId: null }
          });
        }
      } else if (dto.employeeId !== undefined) {
        if (before.employee && before.employee.id !== dto.employeeId) {
          await tx.employee.update({
            where: { id: before.employee.id },
            data: { userAccountId: null }
          });
        }

        if (dto.employeeId) {
          await tx.employee.update({
            where: { id: dto.employeeId },
            data: { userAccountId: account.id }
          });
        }
      }

      await this.writeAudit(tx, "account.update", "UserAccount", account.id, before, account, actorId);

      return account;
    });

    return this.findOne(updated.id);
  }

  async activateAccount(id: string, actorId?: string) {
    await this.updateAccount(id, {
      accountStatus: AccountLifecycleStatus.active
    }, actorId);

    await this.prisma.userAccount.update({ where: { id }, data: { activationScheduledAt: null } });
    await this.deliverInviteIfReady(id, actorId);

    return this.findOne(id);
  }

  async closeAccount(id: string, actorId?: string) {
    return this.updateAccount(id, {
      accountStatus: AccountLifecycleStatus.closed
    }, actorId);
  }

  async resendInvite(id: string, actorId?: string) {
    const account = await this.prisma.userAccount.findUnique({
      where: { id }
    });

    if (!account) {
      throw new NotFoundException(`Account ${id} was not found`);
    }

    if (account.accountStatus !== AccountLifecycleStatus.active) {
      throw new ConflictException("Activate the account before sending an invite email");
    }

    if (!account.email) {
      throw new ConflictException("Tài khoản chưa có email, không gửi được email thông tin đăng nhập.");
    }

    if (!(await this.isInviteEmailEnabled())) {
      throw new ConflictException("SMTP invite email is not enabled or is missing required configuration");
    }

    try {
      let keycloakUserId = account.keycloakUserId;

      if (account.keycloakUserId.startsWith("local-")) {
        const provisioned = await this.keycloakAdmin.provisionUser({
          email: account.email,
          displayName: account.displayName,
          enabled: true,
          requiredActions: ["UPDATE_PASSWORD"],
          roles: [account.adminRole],
          username: account.username ?? account.email
        });

        keycloakUserId = provisioned.id;
      } else {
        await this.keycloakAdmin.updateUser(account.keycloakUserId, {
          enabled: true,
          requiredActions: ["UPDATE_PASSWORD"],
          roles: [account.adminRole]
        });
      }

      await this.keycloakAdmin.sendActivationEmail(keycloakUserId);

      const updated = await this.prisma.userAccount.update({
        where: { id: account.id },
        data: {
          keycloakUserId,
          passwordResetRequired: true,
          inviteEmailRequested: true,
          inviteSentAt: new Date()
        }
      });

      await this.writeSystemAudit("account.invite.resent", "UserAccount", account.id, account, updated, actorId);

      return this.findOne(account.id);
    } catch (error) {
      await this.writeSystemAudit("account.invite.failed", "UserAccount", account.id, null, {
        email: account.email,
        reason: error instanceof Error ? error.message.slice(0, 300) : "unknown_error"
      }, actorId);

      throw error;
    }
  }

  async createGroup(dto: CreatePermissionGroupDto, actorId?: string) {
    const baseId = buildPermissionGroupIdBase(dto.name);
    const permissionKeys = await this.assertKnownPermissionKeys(this.resolvePermissionGroupKeys(dto.permissionKeys ?? []));
    const permissionScopes = await this.resolveGroupScopes(dto.permissionScopes ?? {}, permissionKeys);

    for (let attempt = 1; attempt <= 20; attempt += 1) {
      const id = buildPermissionGroupIdCandidate(baseId, attempt);

      try {
        const group = await this.prisma.$transaction(async (tx) => {
          if (dto.isDefault) await this.clearDefaultGroup(tx, id, actorId);
          return tx.permissionGroup.create({
            data: {
              id,
              name: dto.name,
              description: dto.description,
              roleScope: "user",
              licensePlan: dto.licensePlan,
              isDefault: dto.isDefault ?? false,
              permissions: permissionKeys,
              permissionScopes,
              status: PermissionGroupStatus.active
            }
          });
        });

        await this.prisma.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId,
            action: "permission_group.create",
            entityType: "PermissionGroup",
            entityId: group.id,
            afterValue: this.toAuditJson(group)
          }
        });

        return this.resolvePermissionGroup({ ...group, _count: { accounts: 0 } }, await this.findPermissionCatalog());
      } catch (error) {
        if (this.isUniqueConstraintOn(error, "id")) {
          continue;
        }

        if (this.isUniqueConstraintOn(error, "name")) {
          throw new ConflictException(`Tên nhóm "${dto.name}" đã tồn tại.`);
        }

        throw error;
      }
    }

    throw new ConflictException(`Could not create a unique permission group id for "${dto.name}"`);
  }

  async updateGroup(id: string, dto: UpdatePermissionGroupDto, actorId?: string) {
    const before = await this.prisma.permissionGroup.findUnique({
      where: { id }
    });

    if (!before) {
      throw new NotFoundException(`Permission group ${id} was not found`);
    }

    if (before.status === PermissionGroupStatus.archived) {
      throw new ConflictException("Nhóm đã đóng, không thể sửa.");
    }

    const rawPermissionKeys = dto.permissionKeys;
    const permissionKeys = rawPermissionKeys !== undefined
      ? await this.assertKnownPermissionKeys(this.resolvePermissionGroupKeys(rawPermissionKeys))
      : undefined;
    // Scopes sent by the client override stored ones key by key; keys without a sent scope keep
    // their stored scope, so saving the form never silently narrows a grant it does not show.
    const permissionScopes = permissionKeys !== undefined || dto.permissionScopes !== undefined
      ? await this.resolveGroupScopes(
          { ...parseScopeMap(before.permissionScopes), ...(dto.permissionScopes ?? {}) },
          permissionKeys ?? before.permissions
        )
      : undefined;

    const group = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) await this.clearDefaultGroup(tx, id, actorId);
      return tx.permissionGroup.update({
        where: { id },
        data: {
          name: dto.name,
          description: dto.description,
          roleScope: "user",
          licensePlan: dto.licensePlan,
          isDefault: dto.isDefault,
          permissions: permissionKeys,
          permissionScopes
        },
        include: { _count: { select: { accounts: true } } }
      });
    }).catch((error: unknown) => {
      if (this.isUniqueConstraintOn(error, "name")) throw new ConflictException(`Tên nhóm "${dto.name}" đã tồn tại.`);
      throw error;
    });

    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action: "permission_group.update",
        entityType: "PermissionGroup",
        entityId: group.id,
        beforeValue: this.toAuditJson(before),
        afterValue: this.toAuditJson(group)
      }
    });

    return this.resolvePermissionGroup(group, await this.findPermissionCatalog());
  }

  async archiveGroup(id: string, actorId?: string) {
    const before = await this.prisma.permissionGroup.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            accounts: true
          }
        }
      }
    });

    if (!before) {
      throw new NotFoundException(`Permission group ${id} was not found`);
    }

    if (protectedPermissionGroupIds.has(before.id)) {
      throw new ConflictException("Không thể đóng nhóm mặc định.");
    }

    if (before.status === PermissionGroupStatus.archived) {
      return this.resolvePermissionGroup(before, await this.findPermissionCatalog());
    }

    if (before._count.accounts > 0) {
      throw new ConflictException("Hãy chuyển toàn bộ tài khoản sang nhóm khác trước khi đóng nhóm này.");
    }

    const group = await this.prisma.permissionGroup.update({
      where: { id },
      data: {
        status: PermissionGroupStatus.archived,
        archivedAt: new Date()
      },
      include: {
        _count: {
          select: {
            accounts: true
          }
        }
      }
    });

    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action: "permission_group.archive",
        entityType: "PermissionGroup",
        entityId: group.id,
        beforeValue: this.toAuditJson(before),
        afterValue: this.toAuditJson(group)
      }
    });

    return this.resolvePermissionGroup(group, await this.findPermissionCatalog());
  }

  async restoreGroup(id: string, actorId?: string) {
    const before = await this.prisma.permissionGroup.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            accounts: true
          }
        }
      }
    });

    if (!before) {
      throw new NotFoundException(`Permission group ${id} was not found`);
    }

    if (before.status === PermissionGroupStatus.active) {
      return this.resolvePermissionGroup(before, await this.findPermissionCatalog());
    }

    const group = await this.prisma.permissionGroup.update({
      where: { id },
      data: {
        status: PermissionGroupStatus.active,
        archivedAt: null
      },
      include: {
        _count: {
          select: {
            accounts: true
          }
        }
      }
    });

    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action: "permission_group.restore",
        entityType: "PermissionGroup",
        entityId: group.id,
        beforeValue: this.toAuditJson(before),
        afterValue: this.toAuditJson(group)
      }
    });

    return this.resolvePermissionGroup(group, await this.findPermissionCatalog());
  }

  async deleteGroup(id: string, actorId?: string) {
    const before = await this.prisma.permissionGroup.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            accounts: true
          }
        }
      }
    });

    if (!before) {
      throw new NotFoundException(`Permission group ${id} was not found`);
    }

    if (protectedPermissionGroupIds.has(before.id) || internalPermissionGroupIds.has(before.id)) {
      throw new ConflictException("Không thể xóa nhóm mặc định.");
    }

    if (before._count.accounts > 0) {
      throw new ConflictException("Hãy chuyển toàn bộ tài khoản sang nhóm khác trước khi xóa nhóm này.");
    }

    // Checked again by the delete itself: an account added meanwhile would silently lose its group.
    const { count } = await this.prisma.permissionGroup.deleteMany({ where: { id, accounts: { none: {} } } });
    if (!count) {
      throw new ConflictException("Hãy chuyển toàn bộ tài khoản sang nhóm khác trước khi xóa nhóm này.");
    }

    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action: "permission_group.delete",
        entityType: "PermissionGroup",
        entityId: id,
        beforeValue: this.toAuditJson(before)
      }
    });

    return { id, deleted: true };
  }

  // Only one group is "Nhóm mặc định", as on 1Office.
  private async clearDefaultGroup(tx: Prisma.TransactionClient, exceptId: string, actorId?: string) {
    for (const before of await tx.permissionGroup.findMany({ where: { isDefault: true, id: { not: exceptId } } })) {
      const after = await tx.permissionGroup.update({ where: { id: before.id }, data: { isDefault: false } });
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId,
          action: "permission_group.update",
          entityType: "PermissionGroup",
          entityId: before.id,
          beforeValue: this.toAuditJson(before),
          afterValue: this.toAuditJson(after)
        }
      });
    }
  }

  private resolveAccount(account: AccountWithRelations, permissionCatalog: PermissionCatalogItem[]) {
    const isSystemAdmin = account.adminRole === "system_admin";
    const group = isSystemAdmin ? null : account.permissionGroup;
    const employee = isSystemAdmin ? null : account.employee;
    const customPermissionKeys = !isSystemAdmin && account.customPermissionsEnabled
      ? resolveCustomPermissionKeys(account.customPermissions)
      : [];
    const effectivePermissionKeys = resolveEffectivePermissionKeys(
      {
        adminRole: account.adminRole,
        accountStatus: account.accountStatus,
        permissionGroupStatus: group?.status,
        groupPermissionKeys: group?.permissions,
        customPermissionKeys,
        revokedPermissionKeys: !isSystemAdmin && account.customPermissionsEnabled ? account.customRevokedPermissions : []
      },
      permissionCatalog.map((permission) => permission.key)
    );
    const { licensePlan: _licensePlan, permissionGroup: _permissionGroup, customPermissions: _customPermissions, ...accountData } = account;

    return {
      ...accountData,
      displayName: isSystemAdmin ? "Admin" : account.displayName,
      employeeId: employee?.id ?? null,
      role: account.adminRole,
      status: account.accountStatus,
      groupId: isSystemAdmin ? null : account.permissionGroupId,
      permissionGroupId: isSystemAdmin ? null : account.permissionGroupId,
      customPermissionsEnabled: isSystemAdmin ? false : account.customPermissionsEnabled,
      customPermissionNote: isSystemAdmin ? null : account.customPermissionNote,
      employee: employee
        ? {
            ...employee,
            department: employee.department.name
          }
        : null,
      contact: profileContact(employee),
      group: group ? this.resolvePermissionGroup(group, permissionCatalog) : null,
      customPermissionKeys,
      effectivePermissionKeys,
      effectivePermissions: permissionCatalog.filter((permission) =>
        effectivePermissionKeys.includes(permission.key)
      )
    };
  }

  private resolvePermissionGroup(group: PermissionGroupRecord, permissionCatalog: PermissionCatalogItem[]) {
    const { _count, ...permissionGroup } = group;

    return {
      ...permissionGroup,
      memberCount: _count?.accounts ?? 0,
      permissionKeys: group.permissions,
      permissions: permissionCatalog.filter((permission) =>
        group.permissions.includes(permission.key)
      )
    };
  }

  private async findPermissionCatalog(): Promise<PermissionCatalogItem[]> {
    const permissions = await this.prisma.permissionDefinition.findMany({
      orderBy: [{ sortOrder: "asc" }, { category: "asc" }, { key: "asc" }]
    });
    const defaultPermissions = accountPermissionCatalog.map((permission, index) => ({
      ...permission,
      description: null,
      sortOrder: index + 1
    }));

    if (permissions.length === 0) {
      return defaultPermissions;
    }

    const permissionByKey = new Map<string, PermissionCatalogItem>();

    for (const permission of defaultPermissions) {
      permissionByKey.set(permission.key, permission);
    }

    for (const permission of permissions) {
      permissionByKey.set(permission.key, this.resolvePermissionDefinition(permission));
    }

    return Array.from(permissionByKey.values()).sort(
      (first, second) =>
        first.sortOrder - second.sortOrder ||
        first.category.localeCompare(second.category, "vi") ||
        first.key.localeCompare(second.key)
    );
  }

  private resolvePermissionDefinition(permission: Prisma.PermissionDefinitionGetPayload<{}>): PermissionCatalogItem {
    return {
      key: permission.key,
      category: permission.category,
      label: permission.label,
      description: permission.description,
      adminOnly: permission.adminOnly,
      scopable: permission.scopable,
      sortOrder: permission.sortOrder
    };
  }

  // Keeps only valid scopes for scopable keys the group actually holds.
  private async resolveGroupScopes(scopes: Record<string, unknown>, permissionKeys: string[]) {
    const scopable = await this.prisma.permissionDefinition.findMany({
      where: { key: { in: permissionKeys }, scopable: true },
      select: { key: true }
    });
    const parsed = parseScopeMap(scopes);

    return Object.fromEntries(scopable.flatMap(({ key }) => (parsed[key] ? [[key, parsed[key]]] : [])));
  }

  private resolvePermissionGroupKeys(permissionKeys: string[]) {
    return Array.from(new Set(permissionKeys));
  }

  private async assertKnownPermissionKeys(permissionKeys: string[]) {
    if (permissionKeys.length === 0) {
      return permissionKeys;
    }

    const catalog = await this.findPermissionCatalog();
    const catalogKeys = new Set(catalog.map((permission) => permission.key));
    const unknownKeys = permissionKeys.filter((permissionKey) => !catalogKeys.has(permissionKey));

    if (unknownKeys.length > 0) {
      throw new ConflictException(`Unknown permission keys: ${unknownKeys.join(", ")}`);
    }

    return permissionKeys;
  }

  private async assertAssignablePermissionGroup(groupId: string | null | undefined) {
    if (groupId === undefined || groupId === null) {
      return;
    }

    const group = await this.prisma.permissionGroup.findUnique({
      where: { id: groupId },
      select: {
        id: true,
        status: true
      }
    });

    if (!group) {
      throw new NotFoundException(`Permission group ${groupId} was not found`);
    }

    if (internalPermissionGroupIds.has(group.id)) {
      throw new ConflictException("System admin account is separated from permission groups");
    }

    if (group.status === PermissionGroupStatus.archived) {
      throw new ConflictException("Archived permission groups cannot be assigned to accounts");
    }
  }

  private async assertSingleSystemAdmin(excludedAccountId?: string) {
    const existingAdmin = await this.prisma.userAccount.findFirst({
      where: {
        adminRole: "system_admin",
        ...(excludedAccountId ? { id: { not: excludedAccountId } } : {})
      },
      select: {
        id: true
      }
    });

    if (existingAdmin) {
      throw new ConflictException("System admin account already exists");
    }
  }

  private async writeAudit(
    tx: Prisma.TransactionClient,
    action: string,
    entityType: string,
    entityId: string,
    beforeValue: unknown,
    afterValue: unknown,
    actorId?: string
  ) {
    await tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action,
        entityType,
        entityId,
        beforeValue: beforeValue === null ? undefined : this.toAuditJson(beforeValue),
        afterValue: this.toAuditJson(afterValue)
      }
    });
  }

  private async findOverrideAccount(id: string) {
    const account = await this.prisma.userAccount.findUnique({ where: { id }, select: OVERRIDE_ACCOUNT_SELECT });

    if (!account) {
      throw new NotFoundException(`Account ${id} was not found`);
    }

    return account;
  }

  private toPermissionOverridesView(account: OverrideAccount) {
    const scopes = parseScopeMap(account.customPermissionScopes);
    const overrides: Array<{ key: string; mode: PermissionOverrideMode; scope?: ScopeLevel }> = [
      ...resolveCustomPermissionKeys(account.customPermissions).map((key) => ({
        key,
        mode: "grant" as const,
        ...(scopes[key] ? { scope: scopes[key] } : {})
      })),
      ...resolveCustomPermissionKeys(account.customRevokedPermissions).map((key) => ({ key, mode: "revoke" as const }))
    ];

    return {
      accountId: account.id,
      adminRole: account.adminRole,
      enabled: account.customPermissionsEnabled,
      note: account.customPermissionNote,
      group: account.permissionGroup,
      overrides: overrides.sort((left, right) => left.key.localeCompare(right.key))
    };
  }

  private toAuditJson(value: unknown) {
    // An account snapshot may carry its employee row: no personal numbers in the audit log.
    return JSON.parse(JSON.stringify(redactDeep(value))) as Prisma.InputJsonValue;
  }

  private isUniqueConstraintOn(error: unknown, field: string) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      return false;
    }

    // The pg driver adapter reports the columns under meta.driverAdapterError instead of meta.target.
    const adapter = error.meta?.driverAdapterError as { cause?: { constraint?: { fields?: string[] } } } | undefined;
    const target = error.meta?.target ?? adapter?.cause?.constraint?.fields;

    if (Array.isArray(target)) {
      return target.some((column) => String(column).replaceAll('"', "") === field);
    }

    return typeof target === "string" && target.includes(field);
  }

  private isKeycloakUserEnabled(status: AccountLifecycleStatus) {
    return status === AccountLifecycleStatus.active;
  }

  private async syncKeycloakBeforeUpdate(
    before: Prisma.UserAccountGetPayload<{ include: { employee: true } }>,
    dto: UpdateUserAccountDto
  ) {
    const shouldSync =
      dto.email !== undefined ||
      dto.displayName !== undefined ||
      dto.adminRole !== undefined ||
      dto.accountStatus !== undefined;

    if (!shouldSync) {
      return null;
    }

    const email = dto.email ?? before.email;
    const displayName = dto.displayName ?? before.displayName;
    const adminRole = dto.adminRole ?? before.adminRole;
    const accountStatus = dto.accountStatus ?? before.accountStatus;

    if (before.keycloakUserId.startsWith("local-")) {
      const provisioned = await this.keycloakAdmin.provisionUser({
        email: email ?? undefined,
        displayName,
        enabled: this.isKeycloakUserEnabled(accountStatus),
        roles: [adminRole],
        username: before.username ?? email ?? undefined
      });

      return { userId: provisioned.id };
    }

    await this.keycloakAdmin.updateUser(before.keycloakUserId, {
      email: email ?? undefined,
      displayName,
      enabled: this.isKeycloakUserEnabled(accountStatus),
      roles: [adminRole]
    });

    return null;
  }

  private async deliverInviteIfReady(accountId: string, actorId?: string) {
    const account = await this.prisma.userAccount.findUnique({
      where: { id: accountId },
      select: {
        id: true,
        keycloakUserId: true,
        email: true,
        displayName: true,
        accountStatus: true,
        passwordResetRequired: true,
        inviteEmailRequested: true,
        inviteSentAt: true
      }
    });

    if (!account || !account.inviteEmailRequested || account.inviteSentAt) {
      return;
    }

    if (account.accountStatus !== AccountLifecycleStatus.active) {
      await this.writeSystemAudit("account.invite.deferred", "UserAccount", account.id, null, {
        email: account.email,
        reason: "account_not_active",
        accountStatus: account.accountStatus
      }, actorId);
      return;
    }

    if (!account.email) {
      await this.writeSystemAudit("account.invite.skipped", "UserAccount", account.id, null, {
        reason: "no_email"
      }, actorId);
      return;
    }

    if (!account.passwordResetRequired) {
      await this.writeSystemAudit("account.invite.skipped", "UserAccount", account.id, null, {
        email: account.email,
        reason: "no_required_actions"
      }, actorId);
      return;
    }

    if (!(await this.isInviteEmailEnabled())) {
      await this.writeSystemAudit("account.invite.skipped", "UserAccount", account.id, null, {
        email: account.email,
        reason: "invite_email_disabled"
      }, actorId);
      return;
    }

    try {
      await this.keycloakAdmin.sendActivationEmail(account.keycloakUserId);
      const updated = await this.prisma.userAccount.update({
        where: { id: account.id },
        data: {
          inviteSentAt: new Date()
        }
      });

      await this.writeSystemAudit("account.invite.sent", "UserAccount", account.id, account, updated, actorId);
    } catch (error) {
      await this.writeSystemAudit("account.invite.failed", "UserAccount", account.id, null, {
        email: account.email,
        reason: error instanceof Error ? error.message.slice(0, 300) : "unknown_error"
      }, actorId);
    }
  }

  private async isInviteEmailEnabled() {
    if (this.config.get<string>("ACCOUNT_INVITE_EMAIL_ENABLED") === "true") {
      return true;
    }

    return this.adminSettings.isSmtpEmailEnabled();
  }

  private async writeSystemAudit(
    action: string,
    entityType: string,
    entityId: string,
    beforeValue: unknown,
    afterValue: unknown,
    actorId?: string
  ) {
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action,
        entityType,
        entityId,
        beforeValue: beforeValue === null ? undefined : this.toAuditJson(beforeValue),
        afterValue: this.toAuditJson(afterValue)
      }
    });
  }

  private async writeCatalogAudit(
    action: string,
    entityId: string,
    beforeValue: unknown,
    afterValue: unknown,
    actorId?: string
  ) {
    await this.prisma.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId,
        action,
        entityType: "PermissionDefinition",
        entityId,
        beforeValue: beforeValue === null ? undefined : this.toAuditJson(beforeValue),
        afterValue: afterValue === null ? undefined : this.toAuditJson(afterValue)
      }
    });
  }
}
