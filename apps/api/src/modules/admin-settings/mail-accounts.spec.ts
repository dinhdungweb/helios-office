import { AdminSettingsService } from "./admin-settings.service";
import { ConfigService } from "@nestjs/config";
import { SettingsSecretService } from "../../common/settings-secret.service";
import { MailAccountDto, microsoft } from "./mail-settings.dto";
import { MailAccountsService, publicRow } from "./mail-accounts.service";
import { prepareSender } from "./mail-transport";
import { templateKey } from "./message-templates.controller";
import { payslipMessage } from "../../worker/mail-delivery";

const secrets = new SettingsSecretService(new ConfigService({ NODE_ENV: "test" }));
const dto: MailAccountDto = {
  provider: "Khác",
  fromName: "QA",
  fromEmail: "qa@example.invalid",
  host: "smtp.example.invalid",
  username: "user",
  password: "QA-password",
  security: "starttls",
  port: 587,
  system: true,
  grants: ["user:1", "user:1"],
  anonymous: false,
  basic: false,
};
const old = prepareSender(dto, "id", undefined, secrets);

describe("ST-08 sender settings", () => {
  it("pins provider settings and never returns stored secrets or pending OAuth state", () => {
    const sender = prepareSender({ ...dto, provider: "Gmail", anonymous: true }, "a", undefined, secrets);
    expect(sender).toMatchObject({
      host: "smtp.gmail.com",
      port: 465,
      security: "ssl",
      anonymous: false,
      grants: ["user:1"],
    });
    expect(secrets.decrypt(sender.passwordSecret!)).toBe(dto.password);
    const admin = publicRow(
      {
        ...sender,
        refresh: sender.passwordSecret,
        pending: { state: "secret", actor: "1", expires: 1, verifier: sender.passwordSecret! },
      },
      true,
    );
    expect(JSON.stringify(admin)).not.toMatch(/passwordSecret|pending|refresh|QA-password/);
    expect(publicRow(sender, false)).toEqual({
      id: "a",
      fromEmail: dto.fromEmail,
      fromName: dto.fromName,
      provider: "Gmail",
    });
  });
  it("keeps a saved secret only for the same destination and identity", () => {
    const next = { ...dto, password: undefined };
    expect(prepareSender(next, "id", old, secrets).passwordSecret).toEqual(old.passwordSecret);
    for (const change of [
      { host: "other.invalid" },
      { port: 25 },
      { username: "another" },
      { security: "none" as const },
      { provider: "Office365" as const },
    ]) {
      expect(() => prepareSender({ ...next, ...change }, "id", old, secrets)).toThrow(/mật khẩu/);
    }
    expect(prepareSender({ ...next, anonymous: true }, "id", old, secrets).passwordSecret).toBeUndefined();
  });
  it("requires Microsoft authorization for the exact email before marking primary", () => {
    const ms: MailAccountDto = { ...dto, provider: microsoft };
    expect(() => prepareSender(ms, "id", old, secrets)).toThrow(/Microsoft/);
    const connected = { ...prepareSender({ ...ms, system: false }, "id", old, secrets), refresh: old.passwordSecret };
    expect(prepareSender(ms, "id", connected, secrets).refresh).toBeDefined();
    expect(() => prepareSender({ ...ms, fromEmail: "changed@example.invalid" }, "id", connected, secrets)).toThrow(
      /Microsoft/,
    );
  });
  it("adapts enabled legacy SMTP with no write, checks user grants server-side", async () => {
    const db = {
      adminSetting: {
        findUnique: jest
          .fn()
          .mockResolvedValueOnce(null)
          .mockResolvedValueOnce({ payload: { ...dto, enabled: true } }),
      },
      userAccount: { findUniqueOrThrow: async () => ({ id: "1", permissionGroupId: "qa" }) },
    };
    const svc = new MailAccountsService(db as never, secrets, {} as never, {} as never);
    const user = { account: { id: "1", effectivePermissionKeys: [] } } as never;
    await expect(svc.list(user)).rejects.toThrow();
    db.adminSetting.findUnique.mockResolvedValue({
      payload: [
        { ...old, grants: ["group:qa"] },
        { ...old, id: "other", grants: ["user:2"] },
      ],
    });
    const result = await svc.list(user);
    expect(result.accounts).toEqual([publicRow(old, false)]);
    expect(result.options).toEqual([]);
    await expect(svc.remove("id", user)).rejects.toThrow();
  });
});
describe("ST-11 system mail", () => {
  it("only accepts template identifiers under their own key", () => {
    expect(templateKey("wage.payslip.vi")).toBe("email-template:wage.payslip.vi");
    expect(() => templateKey("smtp")).toThrow();
  });
  it("renders per recipient and falls back to Vietnamese without leaking sample values", async () => {
    const db = {
      payrollCycle: { findUnique: async () => ({ periodStart: new Date("2026-03-01") }) },
      userPreference: { findMany: async () => [{ accountId: "1", value: "en" }] },
      userAccount: { findMany: async () => [{ id: "2", employee: { department: { name: "QA" }, title: "Tester" } }] },
      adminSetting: {
        findMany: async () => [
          {
            key: templateKey("wage.payslip.vi"),
            payload: {
              subject: "Tháng {month}/{year}",
              heading: "<b>{department}</b>",
              html: "<p>{full_name}</p>",
              footer: "<p>{position}</p>",
            },
          },
          { key: templateKey("wage.payslip.en"), payload: { subject: "Pay", html: "Hello {name}" } },
        ],
      },
    };
    const render = await payslipMessage(db as never, { event: "payslip.published", link: "/payroll?cycle=a" } as never, [
      "1",
      "2",
    ]);
    expect(render!("1", "QA1")?.richBody).toBe("Hello QA1");
    expect(render!("2", "QA2")).toMatchObject({ title: "Tháng 3/2026", richBody: "<b>QA</b><p>QA2</p><p>Tester</p>" });
  });
});

it("requires a password except for a linked Microsoft system sender, still validates the address", async () => {
  const service = Object.create(AdminSettingsService.prototype) as AdminSettingsService;
  const payload = { ...dto, enabled: true, password: undefined, provider: microsoft, senderId: "id" };
  const sendMail = jest.fn().mockResolvedValue({ messageId: "id" });
  const connect = jest.fn().mockResolvedValue({ sendMail });
  Object.assign(service, {
    ensureSmtpSetting: async () => ({ payload }),
    readSmtpPayload: () => payload,
    oauthSender: connect,
  });
  const message = { to: "test@example.invalid", subject: "test", text: "test", html: "<p>test</p>" };
  await expect(service.sendEmail(message)).resolves.toMatchObject({ sent: true });
  expect(connect).toHaveBeenCalledWith("id");
  payload.fromEmail = "";
  await expect(service.sendEmail(message)).resolves.toMatchObject({ sent: false, reason: "smtp_incomplete: fromEmail" });
  payload.fromEmail = dto.fromEmail;
  payload.senderId = "";
  await expect(service.sendEmail(message)).resolves.toMatchObject({ sent: false, reason: "smtp_incomplete: password" });
  expect(sendMail).toHaveBeenCalledTimes(1);
});

describe("ST-08 failed mail", () => {
  const admin = { account: { id: "a", adminRole: "system_admin" } } as never;
  const failed = {
    id: "delivery",
    action: "mail.failed",
    actorAccountId: "b",
    createdAt: new Date(),
    afterValue: { retryable: true },
  };
  const auditLog = { findFirst: jest.fn(), findMany: jest.fn(), count: jest.fn().mockResolvedValue(0) };
  const service = new MailAccountsService({ auditLog, $queryRaw: async () => [] } as never, secrets, {} as never, {} as never);
  it("denies a non-manager before reading, and a different manager before loading the payload", async () => {
    await expect(
      service.retry("delivery", { account: { id: "a", effectivePermissionKeys: [] } } as never),
    ).rejects.toMatchObject({ status: 403 });
    expect(auditLog.findFirst).not.toHaveBeenCalled();
    auditLog.findFirst.mockResolvedValueOnce(failed);
    await expect(service.retry("delivery", admin)).rejects.toMatchObject({ status: 403 });
  });
  it("rejects stale or non-replayable deliveries", async () => {
    for (const row of [null, { ...failed, afterValue: {} }, { ...failed, createdAt: new Date(Date.now() - 86400000) }]) {
      auditLog.findFirst.mockResolvedValueOnce(row);
      await expect(service.retry("delivery", admin)).rejects.toMatchObject({ status: 409 });
    }
  });
  it("redacts queue references and disables old, consumed and other senders' attempts", async () => {
    const job = { ...failed, afterValue: { retryable: true, queueId: "test", queueTime: 10, queueAttempt: 2 } };
    auditLog.findMany
      .mockResolvedValueOnce([
        failed,
        { ...job, id: "queued" },
        { ...job, id: "used" },
        { ...job, id: "old", createdAt: new Date(1) },
      ])
      .mockResolvedValueOnce([{ entityId: "used" }]);
    const { logs } = await service.history(1, "failed", admin);
    expect(logs.map((l) => l.retryable)).toEqual([false, true, false, false]);
    expect(logs[1].afterValue).toEqual({});
  });
});

describe("ST-11 localized payslips", () => {
  const notification = { event: "payslip.published", link: "/user/payroll?year=2026&cycle=abc" } as never;
  const languages = ["vi", "en-US", "zh_CN", "ja", "ru", "unknown"];
  function fixtures(items: unknown[] = []) {
    return {
      payrollCycle: { findUnique: async () => ({ periodStart: new Date("2026-12-01") }) },
      adminSetting: { findMany: async () => items },
      userPreference: { findMany: async () => languages.map((value) => ({ accountId: value, value })) },
      userAccount: {
        findMany: async () =>
          languages.map((id) => ({
            id,
            employee: { fullName: "QA " + id, title: "Developer", department: { id: "team", name: "Engineering" } },
          })),
      },
      department: {
        findMany: async () => [
          { id: "team", parentId: "branch", name: "Engineering" },
          { id: "branch", name: "QA Hà Nội", departmentType: "Chi nhánh" },
        ],
      },
    };
  }
  it("uses localized defaults without saved templates and never includes example amounts", async () => {
    const render = await payslipMessage(fixtures() as never, notification, languages);
    const titles = ["PHIẾU LƯƠNG THÁNG", "SALARY STATEMENT", "工资单", "給与明細", "Расчетный лист", "PHIẾU LƯƠNG THÁNG"];
    languages.forEach((id, i) => {
      const slip = render!(id, "Anonymous");
      expect(slip?.title).toBe(titles[i] + " 12/2026");
      expect(slip?.richBody).toContain("QA " + id);
      expect(slip?.richBody).toContain("QA Hà Nội");
      expect(slip?.richBody).toContain("Engineering");
      expect(slip?.richBody).not.toMatch(/\{\w+\}|17,000,000|15,000,000|Nguyễn Văn A/);
    });
  });
  it("uses the saved original only when the user's translation is missing", async () => {
    const render = await payslipMessage(
      fixtures([{ key: templateKey("wage.payslip.vi"), payload: { subject: "QA {month}", html: "{branch}" } }]) as never,
      notification,
      languages,
    );
    expect(render!("en-US", "QA")).toMatchObject({ title: "QA 12", richBody: "QA Hà Nội" });
  });
  it("never substitutes another department for a missing branch on a cycle", async () => {
    const db = fixtures();
    db.department.findMany = async () => [{ id: "team", parentId: "team", name: "Engineering" }];
    const render = await payslipMessage(db as never, notification, languages);
    expect(render!("vi", "QA")?.richBody).toContain("<p>Chi nhánh: </p>");
  });
});
