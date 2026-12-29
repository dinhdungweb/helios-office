import { ConfigService } from "@nestjs/config";
import { KeycloakAdminService } from "../auth/keycloak-admin.service";
import { AccountAccessService } from "./account-access.service";
import { EmployeesService } from "../employees/employees.service";

jest.mock("jose", () => ({}));

function invitationFixture(overrides: Record<string, unknown> = {}) {
  const account = {
    id: "qa", keycloakUserId: "kc-qa", email: "qa@example.invalid", adminRole: "user",
    passwordResetRequired: true, inviteEmailRequested: true, inviteSentAt: null,
    accountStatus: "active", ...overrides
  };
  const db = {
    userAccount: {
      findUnique: jest.fn().mockResolvedValue(account),
      update: jest.fn().mockImplementation(({ data }) => Object.assign(account, data))
    },
    auditLog: { create: jest.fn() }
  };
  const keycloak = { updateUser: jest.fn(), sendActivationEmail: jest.fn() };
  const config = new ConfigService({ ACCOUNT_INVITE_EMAIL_ENABLED: "true" });
  const audit = { contextFields: () => ({}) };
  const access = new AccountAccessService(db as never, keycloak as never, config, {} as never, audit as never);
  const employees = new EmployeesService(db as never, keycloak as never, config, {} as never, {} as never,
    audit as never, {} as never, {} as never, {} as never);
  jest.spyOn(access, "findOne").mockResolvedValue({ id: account.id } as never);
  return { access, employees, keycloak, db };
}

describe("AU-05 / AU-07 invitation mail", () => {
  afterEach(() => { jest.restoreAllMocks(); });

  it.each(["access", "employees"] as const)("uses an invitation once for %s", async (entry) => {
    const fixture = invitationFixture();
    const deliver = entry === "access"
      ? () => fixture.access["deliverInviteIfReady"]("qa")
      : () => fixture.employees["deliverInviteIfReady"]("qa");
    await deliver();
    await deliver();
    expect(fixture.keycloak.sendActivationEmail).toHaveBeenCalledTimes(1);
    expect(fixture.keycloak.sendActivationEmail).toHaveBeenCalledWith("kc-qa");
    expect(fixture.db.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "account.invite.sent" }) });
  });

  it("uses an invitation for an explicit resend", async () => {
    const { access, keycloak } = invitationFixture({ inviteSentAt: new Date() });
    await access.resendInvite("qa");
    expect(keycloak.sendActivationEmail).toHaveBeenCalledWith("kc-qa");
  });

  it.each([{ inviteEmailRequested: false }, { accountStatus: "pending_activation" }, { email: null }])(
    "does not send an ineligible invitation %j", async (overrides) => {
      const { access, keycloak } = invitationFixture(overrides);
      await access["deliverInviteIfReady"]("qa");
      expect(keycloak.sendActivationEmail).not.toHaveBeenCalled();
    });

  it("does not mark a rejected invitation sent", async () => {
    const { access, keycloak, db } = invitationFixture();
    keycloak.sendActivationEmail.mockRejectedValueOnce(new Error("offline"));
    await access["deliverInviteIfReady"]("qa");
    expect(db.userAccount.update).not.toHaveBeenCalled();
    expect(db.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "account.invite.failed" }) });
  });

  it("never reuses the activation header on a password reset for the same user", async () => {
    const http = jest.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ access_token: "qa", expires_in: 300 }))
      .mockResolvedValue(new Response(null, { status: 204 }));
    const client = new KeycloakAdminService(new ConfigService({
      KEYCLOAK_ISSUER: "https://auth.example.invalid/realms/qa",
      ACCOUNT_INVITE_LIFESPAN_SECONDS: "900"
    }));
    await client.sendActivationEmail("kc-qa");
    await client.sendRequiredActionsEmail("kc-qa", ["UPDATE_PASSWORD"]);
    const messages = http.mock.calls.slice(1);
    expect(messages).toHaveLength(2);
    for (const [url, request] of messages) {
      expect(String(url)).toContain("/users/kc-qa/execute-actions-email?");
      expect(String(url)).toContain("lifespan=900");
      expect(request?.body).toBe('["UPDATE_PASSWORD"]');
    }
    expect(new Headers(messages[0][1]?.headers).get("X-Helios-Mail-Purpose")).toBe("activation");
    expect(new Headers(messages[1][1]?.headers).has("X-Helios-Mail-Purpose")).toBe(false);
  });
});
