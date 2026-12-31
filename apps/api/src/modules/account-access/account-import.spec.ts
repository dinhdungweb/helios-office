import { ConflictException, NotFoundException } from "@nestjs/common";
import { AccountImportService, isStrongPassword } from "./account-import.service";

const person = (code: string, more = {}) => ({
  id: "id-" + code, code, fullName: "QA " + code, status: "active", userAccountId: null, workEmail: null, profileData: null, ...more
});
const admin = { account: { id: "acc-admin", employeeId: "id-admin" } } as never;
const options = { permissionGroupId: "grp", randomPassword: true, sendInviteEmail: false };

function setup(people = [person("QA_1"), person("QA_2")]) {
  const prisma = {
    permissionGroup: { findUnique: jest.fn().mockResolvedValue({ status: "active" }) },
    employee: { findMany: jest.fn().mockResolvedValue(people) },
    userAccount: { findFirst: jest.fn().mockResolvedValue(null) },
    auditLog: { create: jest.fn(), findMany: jest.fn() }
  };
  const accounts = { createAccount: jest.fn().mockImplementation(({ username }) => Promise.resolve({ id: "acc-" + username })) };
  const keycloak = { findUserIdByLogin: jest.fn().mockResolvedValue(null) };
  const service = new AccountImportService(prisma as never, accounts as never, keycloak as never, { contextFields: () => ({}) } as never);
  const errors = () => prisma.auditLog.create.mock.calls[0][0].data.afterValue.rows.map((row: { errors: string[] }) => row.errors);
  return { service, prisma, accounts, keycloak, errors };
}

describe("AU-05 import of accounts to activate", () => {
  it("reports every problem of a row in 1Office's words and creates nothing", async () => {
    const { service, prisma, accounts, keycloak, errors } = setup([person("QA_1", { userAccountId: "acc-1" })]);
    prisma.userAccount.findFirst.mockImplementation(({ where }) => Promise.resolve(where.username.equals === "admin" ? { id: "acc-1" } : null));
    keycloak.findUserIdByLogin.mockImplementation((login) => Promise.resolve(login === "ssoonly" ? "kc" : null));
    const missing = "Không tồn tại nhân sự với email hoặc mã nhân sự";
    const names = ["qakhongco1", "", "qa khong hop le!", "qa_zx", "a", "admin", "ssoonly"];
    await service.importRows(admin, { ...options, rows: [...names.map((username) => ({ username, employee: "QA_X" })),
      { username: "qazx", employee: "QA_1" }, { username: "qazx", employee: "" }] });
    expect(errors()).toEqual([
      [missing], ["Tên đăng nhập để trống", missing], ["Tên đăng nhập chứa ký tự không hợp lệ", missing],
      ["Tên đăng nhập chứa ký tự không hợp lệ", missing], ["Tên đăng nhập phải lớn hơn 3 ký tự", missing],
      [missing, "Tên đăng nhập admin đã tồn tại với nhân sự QA_1"], [missing, "Tên đăng nhập ssoonly đã tồn tại"],
      ["Nhân sự đã có tài khoản"], [missing]
    ]);
    expect(accounts.createAccount).not.toHaveBeenCalled();
  });

  it("activates by code or email and carries on after a refused row", async () => {
    const { service, accounts, errors } = setup([person("QA_1"), person("QA_2", { workEmail: "Hai@test.invalid" }), person("QA_3")]);
    accounts.createAccount.mockRejectedValueOnce(new ConflictException("Tên đăng nhập hoặc email đã được sử dụng."));
    const result = await service.importRows(admin, { ...options, rows: [
      { username: "qa.ba", employee: "QA_3" }, { username: " qa.mot ", employee: "qa_1" }, { username: "qa.hai", employee: "hai@test.invalid" },
      { username: "qa.mot2", employee: "QA_1" }
    ] });
    expect(result).toMatchObject({ success: 2, total: 4 });
    expect(errors()).toEqual([["Tên đăng nhập hoặc email đã được sử dụng."], [], [], ["Nhân sự đã có tài khoản"]]);
    expect(accounts.createAccount).toHaveBeenNthCalledWith(2, expect.objectContaining({
      username: "qa.mot", employeeId: "id-QA_1", accountStatus: "active", permissionGroupId: "grp", requirePasswordChange: true
    }), "id-admin");
  });

  it("does not guess between people sharing an email", async () => {
    const { service, accounts, errors } = setup([person("QA_1", { workEmail: "a@test.invalid" }), person("QA_2", { workEmail: "a@test.invalid" })]);
    await service.importRows(admin, { ...options, rows: [{ username: "qa.mot", employee: "a@test.invalid" }] });
    expect(errors()).toEqual([["Có nhiều nhân sự cùng email này, hãy dùng mã nhân sự"]]);
    expect(accounts.createAccount).not.toHaveBeenCalled();
  });

  it("requires a strong shared password and keeps it out of the log", async () => {
    expect(["Abcdef12", "abcdef1!"].every(isStrongPassword)).toBe(true);
    expect(["Abc12!", "abcdefgh1", "ABCDEFGH"].some(isStrongPassword)).toBe(false);
    const { service, prisma, accounts } = setup();
    const rows = [{ username: "qa.mot", employee: "QA_1" }];
    await expect(service.importRows(admin, { ...options, randomPassword: false, password: "yeu", rows })).rejects.toThrow("3/4 loại");
    await service.importRows(admin, { ...options, randomPassword: false, password: "Qa-test-123", rows });
    expect(accounts.createAccount.mock.calls[0][0]).toMatchObject({ initialPassword: "Qa-test-123" });
    expect(JSON.stringify(prisma.auditLog.create.mock.calls)).not.toContain("Qa-test-123");
  });

  it("joins the parts of one file and hides other people's imports", async () => {
    const { service, prisma } = setup();
    const part = (username: string, errors: string[], minute: number) => ({
      createdAt: new Date(Date.UTC(2026, 11, 31, 9, minute)), actorAccount: { displayName: "Admin" },
      afterValue: { started: `2026-12-31T08:0${minute}:00.000Z`, rows: [{ username, employee: "QA", errors }] }
    });
    prisma.auditLog.findMany.mockResolvedValueOnce([part("mot", [], 1), part("hai", ["lỗi"], 2)]).mockResolvedValueOnce([]);
    expect(await service.findImport(admin, "job")).toMatchObject({
      started: "2026-12-31T08:01:00.000Z", ended: new Date(Date.UTC(2026, 11, 31, 9, 2)), success: 1, total: 2, rows: [{ username: "mot" }, { username: "hai" }]
    });
    expect(prisma.auditLog.findMany.mock.calls[0][0].where).toMatchObject({ actorAccountId: "acc-admin", entityId: "job" });
    await expect(service.findImport(admin, "job")).rejects.toThrow(NotFoundException);
  });
});
