import { BadRequestException, ConflictException } from "@nestjs/common";
import { validate } from "class-validator";
import { AccountAccessService } from "./account-access.service";
import { CreateUserAccountDto } from "./account-access.dto";
import { activationInstant, profileContact, usernameBase } from "./account-provisioning.utils";
import { KeycloakAdminService } from "../auth/keycloak-admin.service";

jest.mock("jose", () => ({}));

function setup(employee: Record<string, unknown> | null = { id: "emp-1", fullName: "Đỗ Văn Phúc", userAccountId: null, status: "active" }) {
  const tx = {
    userAccount: { create: jest.fn().mockImplementation(async ({ data }) => ({ id: "new-account", ...data })) },
    employee: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    auditLog: { create: jest.fn().mockResolvedValue({}) }
  };
  const prisma = {
    employee: { findUnique: jest.fn().mockResolvedValue(employee), findMany: jest.fn().mockResolvedValue([]) },
    userAccount: { findUnique: jest.fn().mockResolvedValue(null), findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
    permissionDefinition: { findMany: jest.fn().mockResolvedValue([]) },
    permissionGroup: { findUnique: jest.fn().mockResolvedValue({ id: "grp-employees", status: "active" }) },
    $transaction: jest.fn().mockImplementation(async (fn) => fn(tx))
  };
  const keycloak = {
    provisionUser: jest.fn().mockResolvedValue({ id: "new-kc", username: "phucdv" }),
    findUserIdByLogin: jest.fn().mockResolvedValue(null), updateUser: jest.fn().mockResolvedValue(undefined)
  };
  const service = new AccountAccessService(prisma as never, keycloak as never, { get: () => undefined } as never,
    {} as never, { contextFields: () => ({}) } as never);
  jest.spyOn(service, "findOne").mockResolvedValue({ id: "new-account" } as never);
  return { service, prisma, tx, keycloak };
}

const payload = { employeeId: "emp-1", email: "qa@example.invalid", displayName: "Đỗ Văn Phúc", permissionGroupId: "grp-employees", accountStatus: "active" as const, autoUsername: true, randomPassword: true };

describe("AU-05 account provisioning", () => {
  it("normalizes Vietnamese names and uses suffixes when a username is occupied", async () => {
    expect(usernameBase("Đỗ Văn Phúc")).toBe("phucdv");
    const { service, keycloak, tx } = setup();
    keycloak.findUserIdByLogin.mockResolvedValueOnce("occupied" as never).mockResolvedValueOnce(null);
    await service.createAccount(payload, "actor");
    expect(keycloak.provisionUser).toHaveBeenCalledWith(expect.objectContaining({ username: "phucdv1", createOnly: true, temporaryPassword: true, enabled: true }));
    const password = keycloak.provisionUser.mock.calls[0][0].initialPassword;
    expect(password).toHaveLength(12);
    expect(JSON.stringify(tx.auditLog.create.mock.calls)).not.toContain(password);
    expect(tx.employee.updateMany).toHaveBeenCalledWith({ where: { id: "emp-1", userAccountId: null }, data: { userAccountId: "new-account" } });
  });

  it.each([
    [{ id: "emp-1", userAccountId: "existing", status: "active" }, ConflictException],
    [{ id: "emp-1", userAccountId: null, status: "resigned" }, BadRequestException],
    [null, Error]
  ])("rejects an ineligible profile before touching the identity provider", async (employee, error) => {
    const { service, keycloak } = setup(employee);
    await expect(service.createAccount(payload)).rejects.toBeInstanceOf(error);
    expect(keycloak.provisionUser).not.toHaveBeenCalled();
  });

  it("keeps a future activation disabled in Keycloak and records the Vietnam start of day", async () => {
    const { service, keycloak, tx } = setup();
    await service.createAccount({ ...payload, activationDate: "2099-01-02" });
    expect(keycloak.provisionUser).toHaveBeenCalledWith(expect.objectContaining({ enabled: false }));
    expect(tx.userAccount.create).toHaveBeenCalledWith({ data: expect.objectContaining({ accountStatus: "pending_activation", activationScheduledAt: new Date("2099-01-01T17:00:00Z") }) });
  });

  it("does not replace an employee binding when two requests race; disables the unused identity", async () => {
    const { service, tx, keycloak } = setup();
    tx.employee.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.createAccount(payload)).rejects.toBeInstanceOf(ConflictException);
    expect(keycloak.updateUser).toHaveBeenCalledWith("new-kc", { enabled: false });
  });

  it("rejects malformed dates and passwords at the API boundary", async () => {
    expect(() => activationInstant("2026-02-30")).toThrow(BadRequestException);
    expect(() => activationInstant("2026-12-04T00:00:00Z")).toThrow(BadRequestException);
    const dto = Object.assign(new CreateUserAccountDto(), payload, { activationDate: "bad", initialPassword: "123" });
    expect((await validate(dto)).map(({ property }) => property)).toEqual(expect.arrayContaining(["activationDate", "initialPassword"]));
  });

  it("only selects pending accounts whose scheduled activation is due", async () => {
    const { service, prisma } = setup();
    prisma.userAccount.findMany.mockResolvedValue([{ id: "due" }] as never);
    const activate = jest.spyOn(service, "activateAccount").mockResolvedValue({} as never);
    const now = new Date("2026-12-04T10:00:00Z");
    expect(await service.activateDueAccounts(now)).toEqual({ activated: 1, failed: 0 });
    expect(prisma.userAccount.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { accountStatus: "pending_activation", activationScheduledAt: { lte: now } } }));
    expect(activate).toHaveBeenCalledWith("due");
    prisma.userAccount.findMany.mockResolvedValue([{ id: "failed" }, { id: "next" }] as never);
    activate.mockRejectedValueOnce(new Error("Unavailable")).mockResolvedValueOnce({} as never);
    expect(await service.activateDueAccounts(now)).toEqual({ activated: 1, failed: 1 });
  });

  it("provisions a profile without email like 1Office, without inventing an address", async () => {
    const { service, keycloak, tx, prisma } = setup();
    const { email: _omit, ...withoutEmail } = payload;
    void _omit;
    const dto = Object.assign(new CreateUserAccountDto(), withoutEmail);
    expect((await validate(dto)).map(({ property }) => property)).not.toContain("email");
    await service.createAccount({ ...withoutEmail, sendInviteEmail: true }, "actor");
    expect(prisma.userAccount.findFirst).not.toHaveBeenCalled();
    expect(keycloak.provisionUser).toHaveBeenCalledWith(expect.objectContaining({ email: undefined, username: "phucdv" }));
    expect(tx.userAccount.create).toHaveBeenCalledWith({ data: expect.objectContaining({ email: null, username: "phucdv" }) });
  });

  it("reads the contact from the profile: company email first, then the personal one", () => {
    const profileData = { email: "import@example.com", phone: " 0900000001 ", hometown: "Hà Nội", birthDate: "1990-06-05" };
    expect(profileContact({ workEmail: null, profileData })).toEqual({ email: "import@example.com", phone: "0900000001", hometown: "Hà Nội", birthDate: "1990-06-05" });
    expect(profileContact({ workEmail: "work@example.com", profileData }).email).toBe("work@example.com");
    expect(profileContact({ profileData: { ...profileData, personalEmail: "new@example.com" } }).email).toBe("new@example.com");
    expect(profileContact({ profileData: { email: "không có, first@example.com; second@example.com" } }).email).toBe("first@example.com");
    expect(profileContact(null)).toEqual({ email: null, phone: null, hometown: null, birthDate: null });
  });

  const importedEmployee = { id: "emp-1", fullName: "Đỗ Văn Phúc", userAccountId: null, status: "active", workEmail: null, profileData: { email: "Import@example.com" } };
  const { email: _payloadEmail, ...withoutRequestEmail } = payload;
  void _payloadEmail;

  it("uses the personal email of an imported profile", async () => {
    const { service, keycloak, tx } = setup(importedEmployee);
    await service.createAccount(withoutRequestEmail);
    expect(keycloak.provisionUser).toHaveBeenCalledWith(expect.objectContaining({ email: "Import@example.com" }));
    expect(tx.userAccount.create).toHaveBeenCalledWith({ data: expect.objectContaining({ email: "Import@example.com" }) });
  });

  it("still provisions, without email, when another account holds the profile's address in any letter case", async () => {
    const { service, prisma, keycloak, tx } = setup(importedEmployee);
    prisma.userAccount.findFirst.mockResolvedValue({ id: "closed-account" } as never);
    await service.createAccount(withoutRequestEmail);
    expect(prisma.userAccount.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { email: { equals: "Import@example.com", mode: "insensitive" } } }));
    expect(keycloak.provisionUser).toHaveBeenCalledWith(expect.objectContaining({ email: undefined }));
    expect(tx.userAccount.create).toHaveBeenCalledWith({ data: expect.objectContaining({ email: null }) });
    await expect(service.createAccount(payload)).rejects.toBeInstanceOf(ConflictException);
  });

  it("does not reuse an address only the identity provider still holds", async () => {
    const { service, keycloak } = setup(importedEmployee);
    keycloak.findUserIdByLogin.mockImplementation(async (login: string) => (login.includes("@") ? "orphan-kc" : null) as never);
    await service.createAccount(withoutRequestEmail);
    expect(keycloak.provisionUser).toHaveBeenCalledWith(expect.objectContaining({ email: undefined, username: "phucdv" }));
  });

  it("needs a username when there is no email", async () => {
    const service = new KeycloakAdminService({} as never);
    await expect(service.provisionUser({ createOnly: true, displayName: payload.displayName, enabled: true, roles: ["user"] })).rejects.toBeInstanceOf(BadRequestException);
    const { service: accounts, keycloak } = setup(null);
    await expect(accounts.createAccount({ displayName: "QA", permissionGroupId: "grp-employees", accountStatus: "active" })).rejects.toBeInstanceOf(BadRequestException);
    expect(keycloak.provisionUser).not.toHaveBeenCalled();
  });

  it("never resets a pre-existing identity during account creation", async () => {
    const service = new KeycloakAdminService({} as never);
    jest.spyOn(service as never, "findUser").mockResolvedValue({ id: "existing-kc" } as never);
    const update = jest.spyOn(service, "updateUser");
    await expect(service.provisionUser({ createOnly: true, email: payload.email, displayName: payload.displayName, enabled: true, roles: ["user"], username: "someone" })).rejects.toBeInstanceOf(ConflictException);
    expect(update).not.toHaveBeenCalled();
  });
});
