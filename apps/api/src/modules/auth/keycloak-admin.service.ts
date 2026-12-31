import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

type KeycloakTokenResponse = {
  access_token?: string;
  expires_in?: number;
};

type KeycloakUserRepresentation = {
  id?: string;
  username?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  enabled?: boolean;
  emailVerified?: boolean;
  requiredActions?: string[];
  credentials?: Array<{
    type: "password";
    value: string;
    temporary: boolean;
  }>;
};

type KeycloakRoleRepresentation = {
  id: string;
  name: string;
};

type KeycloakRealmRepresentation = {
  smtpServer?: Record<string, string>;
};

export type ProvisionKeycloakUserInput = {
  createOnly?: boolean;
  // AU-05: optional, like 1Office; then username identifies the person.
  email?: string;
  displayName: string;
  enabled: boolean;
  initialPassword?: string;
  temporaryPassword?: boolean;
  requiredActions?: string[];
  roles: string[];
  username?: string;
};

export type PasswordCheck = "valid" | "update_required" | "invalid";

// `start` and `lastAccess` are epoch milliseconds.
export type KeycloakUserSession = {
  id: string;
  ipAddress?: string;
  start?: number;
  lastAccess?: number;
  clients?: Record<string, string>;
};

export type UpdateKeycloakUserInput = {
  displayName?: string;
  email?: string;
  enabled?: boolean;
  requiredActions?: string[];
  roles?: string[];
};

@Injectable()
export class KeycloakAdminService {
  private tokenCache: { token: string; expiresAt: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  async provisionUser(input: ProvisionKeycloakUserInput) {
    const login = input.username ?? input.email;
    if (!login) throw new BadRequestException("Cần tên đăng nhập hoặc email để tạo tài khoản.");
    const username = this.normalizeUsername(login);
    const existing = await this.findUser(username, input.email);
    const profile = this.splitDisplayName(input.displayName);

    if (existing?.id) {
      if (input.createOnly) throw new ConflictException("Tên đăng nhập hoặc email đã được sử dụng.");
      await this.updateUser(existing.id, {
        displayName: input.displayName,
        email: input.email,
        enabled: input.enabled,
        roles: input.roles
      });

      if (input.initialPassword) {
        await this.setPassword(existing.id, input.initialPassword, Boolean(input.temporaryPassword));
      }

      if (input.requiredActions) {
        await this.updateUser(existing.id, {
          requiredActions: input.requiredActions
        });
      }

      return { id: existing.id, username };
    }

    const token = await this.getAdminToken();
    const response = await fetch(this.adminUrl("users"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        username,
        email: input.email,
        firstName: profile.firstName,
        lastName: profile.lastName,
        enabled: input.enabled,
        emailVerified: Boolean(input.email),
        requiredActions: input.requiredActions ?? [],
        credentials: input.initialPassword
          ? [
              {
                type: "password",
                value: input.initialPassword,
                temporary: Boolean(input.temporaryPassword)
              }
            ]
          : undefined
      } satisfies KeycloakUserRepresentation)
    });

    if (!response.ok) {
      await this.throwKeycloakError("create user", response);
    }

    const location = response.headers.get("location");
    const id = location?.split("/").pop() ?? (await this.findUser(username, input.email))?.id;

    if (!id) {
      throw new ServiceUnavailableException("Keycloak user was created but could not be resolved");
    }

    await this.setRealmRoles(id, input.roles);

    return { id, username };
  }

  async updateUser(userId: string, input: UpdateKeycloakUserInput) {
    const token = await this.getAdminToken();
    const body: KeycloakUserRepresentation = {};

    if (input.email !== undefined) {
      body.email = input.email;
    }

    if (input.displayName !== undefined) {
      const profile = this.splitDisplayName(input.displayName);
      body.firstName = profile.firstName;
      body.lastName = profile.lastName;
    }

    if (input.enabled !== undefined) {
      body.enabled = input.enabled;
    }

    if (input.requiredActions !== undefined) {
      body.requiredActions = input.requiredActions;
    }

    if (Object.keys(body).length > 0) {
      const response = await fetch(this.adminUrl(`users/${encodeURIComponent(userId)}`), {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        await this.throwKeycloakError("update user", response);
      }
    }

    if (input.roles) {
      await this.setRealmRoles(userId, input.roles);
    }
  }

  async setUserEnabled(userId: string, enabled: boolean) {
    await this.updateUser(userId, { enabled });
  }

  sendActivationEmail(userId: string) {
    return this.sendRequiredActionsEmail(userId, ["UPDATE_PASSWORD"], "activation");
  }

  async sendRequiredActionsEmail(userId: string, actions: string[], purpose?: "activation") {
    const token = await this.getAdminToken();
    const url = this.adminUrl(`users/${encodeURIComponent(userId)}/execute-actions-email`);
    const clientId = this.config.get<string>("KEYCLOAK_ACCOUNT_CLIENT_ID") || this.config.get<string>("KEYCLOAK_CLIENT_ID");
    const redirectUri = this.config.get<string>("ACCOUNT_INVITE_REDIRECT_URI");
    const lifespan = this.config.get<string>("ACCOUNT_INVITE_LIFESPAN_SECONDS");

    if (clientId) {
      url.searchParams.set("client_id", clientId);
    }

    if (redirectUri) {
      url.searchParams.set("redirect_uri", redirectUri);
    }

    if (lifespan) {
      url.searchParams.set("lifespan", lifespan);
    }

    const response = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        // Request-local only. Forgot/admin resets use the unchanged Keycloak template.
        ...(purpose === "activation" ? { "X-Helios-Mail-Purpose": "activation" } : {})
      },
      body: JSON.stringify(actions)
    });

    if (!response.ok) {
      await this.throwKeycloakError("send required actions email", response);
    }
  }

  // Proves a password with a password grant on the web client, then ends the session that grant
  // opened. Keycloak checks the credentials before required actions, so "Account is not fully set
  // up" means the password was right but the account must change it first (temporary password).
  async checkPassword(username: string, password: string): Promise<PasswordCheck> {
    const clientId = this.config.get<string>("KEYCLOAK_CLIENT_ID");

    if (!clientId) {
      throw new ServiceUnavailableException("KEYCLOAK_CLIENT_ID is not configured");
    }

    const body = new URLSearchParams({ grant_type: "password", client_id: clientId, username, password, scope: "openid" });
    const clientSecret = this.config.get<string>("KEYCLOAK_CLIENT_SECRET");
    if (clientSecret) body.set("client_secret", clientSecret);

    const response = await fetch(`${this.issuer()}/protocol/openid-connect/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body
    });

    if (response.status === 400 || response.status === 401) {
      const error = (await response.json().catch(() => ({}))) as { error_description?: string };
      return error.error_description === "Account is not fully set up" ? "update_required" : "invalid";
    }

    if (!response.ok) {
      await this.throwKeycloakError("check password", response);
    }

    const tokenSet = (await response.json()) as { refresh_token?: string };
    if (tokenSet.refresh_token) {
      const logout = new URLSearchParams({ client_id: clientId, refresh_token: tokenSet.refresh_token });
      if (clientSecret) logout.set("client_secret", clientSecret);
      await fetch(`${this.issuer()}/protocol/openid-connect/logout`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: logout
      }).catch(() => undefined);
    }

    return "valid";
  }

  // Like setPassword, but a password the realm policy rejects is the caller's mistake (400), not an outage.
  async resetPassword(userId: string, password: string, temporary: boolean) {
    const token = await this.getAdminToken();
    const response = await fetch(this.adminUrl(`users/${encodeURIComponent(userId)}/reset-password`), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ type: "password", value: password, temporary })
    });

    if (response.status === 400) {
      const error = (await response.json().catch(() => ({}))) as { error_description?: string; errorMessage?: string; error?: string };
      throw new BadRequestException(`Mật khẩu không đạt chính sách: ${error.error_description ?? error.errorMessage ?? error.error ?? "invalid password"}`);
    }

    if (!response.ok) {
      await this.throwKeycloakError("reset user password", response);
    }
  }

  async removeRequiredAction(userId: string, action: string) {
    const token = await this.getAdminToken();
    const response = await fetch(this.adminUrl(`users/${encodeURIComponent(userId)}`), {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!response.ok) {
      await this.throwKeycloakError("read user", response);
    }

    const user = (await response.json()) as KeycloakUserRepresentation;
    const remaining = (user.requiredActions ?? []).filter((item) => item !== action);

    if (remaining.length !== (user.requiredActions ?? []).length) {
      await this.updateUser(userId, { requiredActions: remaining });
    }
  }

  // Ends every Keycloak session of the user; their refresh tokens stop working at the next refresh.
  // Keycloak's own user logout leaves offline sessions ("Ghi nhớ đăng nhập", AU-26) running, so
  // those are ended one by one.
  async logoutUser(userId: string) {
    const token = await this.getAdminToken();
    const response = await fetch(this.adminUrl(`users/${encodeURIComponent(userId)}/logout`), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!response.ok) {
      await this.throwKeycloakError("logout user", response);
    }

    for (const session of await this.listOfflineSessions(userId, token)) {
      await this.endSession(session.id, true, token);
    }
  }

  async listUserSessions(userId: string) {
    const token = await this.getAdminToken();
    const response = await fetch(this.adminUrl(`users/${encodeURIComponent(userId)}/sessions`), {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!response.ok) {
      await this.throwKeycloakError("list user sessions", response);
    }

    const online = (await response.json()) as KeycloakUserSession[];
    return [...online, ...(await this.listOfflineSessions(userId, token))];
  }

  async deleteSession(sessionId: string) {
    const token = await this.getAdminToken();
    await this.endSession(sessionId, false, token);
    await this.endSession(sessionId, true, token);
  }

  // Remembered sign-ins of the web client. Keycloak lists offline sessions per client, by its
  // internal id.
  private async listOfflineSessions(userId: string, token: string) {
    const headers = { Authorization: `Bearer ${token}` };
    const clientId = this.config.get<string>("KEYCLOAK_CLIENT_ID");
    if (!clientId) return [];

    const clientUrl = this.adminUrl("clients");
    clientUrl.searchParams.set("clientId", clientId);
    const clientResponse = await fetch(clientUrl, { headers });
    if (!clientResponse.ok) await this.throwKeycloakError("find web client", clientResponse);
    const [client] = (await clientResponse.json()) as Array<{ id: string }>;
    if (!client) return [];

    const response = await fetch(this.adminUrl(`users/${encodeURIComponent(userId)}/offline-sessions/${encodeURIComponent(client.id)}`), { headers });
    if (!response.ok) await this.throwKeycloakError("list offline sessions", response);

    return response.json() as Promise<KeycloakUserSession[]>;
  }

  private async endSession(sessionId: string, offline: boolean, token: string) {
    const url = this.adminUrl(`sessions/${encodeURIComponent(sessionId)}`);
    if (offline) url.searchParams.set("isOffline", "true");
    const response = await fetch(url, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });

    // 404: the session already ended, which is what the caller wanted.
    if (!response.ok && response.status !== 404) {
      await this.throwKeycloakError("delete session", response);
    }
  }

  // Keycloak user id for what a person types in the login box: a username, or an email when the
  // realm allows email login.
  async findUserIdByLogin(login: string) {
    const token = await this.getAdminToken();
    const value = this.normalizeUsername(login);
    const byUsername = await this.searchUsers({ username: value, exact: "true" }, token);
    const user = byUsername[0] ?? (value.includes("@") ? (await this.searchUsers({ email: value, exact: "true" }, token))[0] : undefined);

    return user?.id ?? null;
  }

  // SSO idle timeout: a session not refreshed for this long ends, so its refresh token stops
  // working. Partial realm updates leave every other realm setting as it is.
  async updateRealmSessionIdle(idleSeconds: number) {
    const token = await this.getAdminToken();
    const response = await fetch(this.adminUrl(""), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ ssoSessionIdleTimeout: idleSeconds })
    });

    if (!response.ok) {
      await this.throwKeycloakError("update realm session idle timeout", response);
    }
  }

  async updateRealmSmtpSettings(smtpServer: Record<string, string>) {
    const token = await this.getAdminToken();
    const currentResponse = await fetch(this.adminUrl(""), {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!currentResponse.ok) {
      await this.throwKeycloakError("read realm", currentResponse);
    }

    const currentRealm = (await currentResponse.json()) as KeycloakRealmRepresentation;
    const response = await fetch(this.adminUrl(""), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        ...currentRealm,
        smtpServer
      })
    });

    if (!response.ok) {
      await this.throwKeycloakError("update realm smtp", response);
    }
  }

  private async setPassword(userId: string, password: string, temporary: boolean) {
    const token = await this.getAdminToken();
    const response = await fetch(this.adminUrl(`users/${encodeURIComponent(userId)}/reset-password`), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        type: "password",
        value: password,
        temporary
      })
    });

    if (!response.ok) {
      await this.throwKeycloakError("set user password", response);
    }
  }

  private async findUser(username: string, email?: string) {
    const token = await this.getAdminToken();
    const byUsername = await this.searchUsers({ username, exact: "true" }, token);

    if (byUsername[0]) {
      return byUsername[0];
    }

    if (!email) {
      return null;
    }

    const byEmail = await this.searchUsers({ email, exact: "true" }, token);
    return byEmail[0] ?? null;
  }

  private async searchUsers(query: Record<string, string>, token: string) {
    const url = this.adminUrl("users");

    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!response.ok) {
      await this.throwKeycloakError("search users", response);
    }

    return response.json() as Promise<KeycloakUserRepresentation[]>;
  }

  private async setRealmRoles(userId: string, roleNames: string[]) {
    const desiredRoleNames = Array.from(new Set(roleNames.filter(Boolean)));
    const desiredRoles = await Promise.all(desiredRoleNames.map((roleName) => this.ensureRealmRole(roleName)));
    const managedRoles = await Promise.all(["system_admin", "user"].map((roleName) => this.ensureRealmRole(roleName)));
    const token = await this.getAdminToken();

    const removeRoles = managedRoles.filter((role) => !desiredRoleNames.includes(role.name));

    if (removeRoles.length > 0) {
      const removeResponse = await fetch(this.adminUrl(`users/${encodeURIComponent(userId)}/role-mappings/realm`), {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(removeRoles)
      });

      if (!removeResponse.ok) {
        await this.throwKeycloakError("remove realm roles", removeResponse);
      }
    }

    if (desiredRoles.length > 0) {
      const addResponse = await fetch(this.adminUrl(`users/${encodeURIComponent(userId)}/role-mappings/realm`), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(desiredRoles)
      });

      if (!addResponse.ok) {
        await this.throwKeycloakError("assign realm roles", addResponse);
      }
    }
  }

  private async ensureRealmRole(name: string): Promise<KeycloakRoleRepresentation> {
    const token = await this.getAdminToken();
    const getResponse = await fetch(this.adminUrl(`roles/${encodeURIComponent(name)}`), {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (getResponse.ok) {
      return getResponse.json() as Promise<KeycloakRoleRepresentation>;
    }

    if (getResponse.status !== 404) {
      await this.throwKeycloakError("read realm role", getResponse);
    }

    const createResponse = await fetch(this.adminUrl("roles"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ name })
    });

    if (!createResponse.ok && createResponse.status !== 409) {
      await this.throwKeycloakError("create realm role", createResponse);
    }

    const retryResponse = await fetch(this.adminUrl(`roles/${encodeURIComponent(name)}`), {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!retryResponse.ok) {
      await this.throwKeycloakError("read created realm role", retryResponse);
    }

    return retryResponse.json() as Promise<KeycloakRoleRepresentation>;
  }

  private async getAdminToken() {
    const cached = this.tokenCache;
    const now = Date.now();

    if (cached && cached.expiresAt > now + 30_000) {
      return cached.token;
    }

    const body = new URLSearchParams({
      grant_type: "password",
      client_id: this.config.get<string>("KEYCLOAK_ADMIN_CLIENT_ID") || "admin-cli",
      username: this.config.get<string>("KEYCLOAK_ADMIN_USERNAME") || "admin",
      password: this.config.get<string>("KEYCLOAK_ADMIN_PASSWORD") || "admin"
    });
    const response = await fetch(
      `${this.keycloakOrigin()}/realms/${encodeURIComponent(this.adminRealm())}/protocol/openid-connect/token`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body
      }
    );

    if (!response.ok) {
      await this.throwKeycloakError("get admin token", response);
    }

    const tokenSet = (await response.json()) as KeycloakTokenResponse;

    if (!tokenSet.access_token) {
      throw new ServiceUnavailableException("Keycloak admin token response is missing access_token");
    }

    this.tokenCache = {
      token: tokenSet.access_token,
      expiresAt: now + (tokenSet.expires_in ?? 60) * 1000
    };

    return tokenSet.access_token;
  }

  private adminUrl(path: string) {
    return new URL(
      `/admin/realms/${encodeURIComponent(this.realmName())}/${path.replace(/^\/+/, "")}`,
      this.keycloakOrigin()
    );
  }

  private keycloakOrigin() {
    return new URL(this.issuer()).origin;
  }

  private realmName() {
    const pathname = new URL(this.issuer()).pathname;
    const match = pathname.match(/\/realms\/([^/]+)/);

    if (!match) {
      throw new ServiceUnavailableException("KEYCLOAK_ISSUER must include /realms/<realm>");
    }

    return decodeURIComponent(match[1]);
  }

  private adminRealm() {
    return this.config.get<string>("KEYCLOAK_ADMIN_REALM") || "master";
  }

  private issuer() {
    const issuer = this.config.get<string>("KEYCLOAK_ISSUER");

    if (!issuer) {
      throw new ServiceUnavailableException("KEYCLOAK_ISSUER is not configured");
    }

    return issuer.replace(/\/+$/, "");
  }

  private normalizeUsername(value: string) {
    return value.trim().toLowerCase();
  }

  private splitDisplayName(displayName: string) {
    const parts = displayName.trim().split(/\s+/).filter(Boolean);

    if (parts.length <= 1) {
      const fallback = parts[0] ?? displayName.trim();
      return {
        firstName: fallback,
        lastName: fallback
      };
    }

    return {
      firstName: parts.slice(0, -1).join(" "),
      lastName: parts.at(-1) ?? parts[0]
    };
  }

  private async throwKeycloakError(action: string, response: Response): Promise<never> {
    const body = await response.text().catch(() => "");
    const detail = body ? `: ${body.slice(0, 300)}` : "";
    throw new ServiceUnavailableException(`Keycloak ${action} failed with ${response.status}${detail}`);
  }
}
