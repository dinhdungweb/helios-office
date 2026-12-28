import { validateSync } from "class-validator";
import { MailAccountsService } from "./mail-accounts.service";
import { AdminSettingsService } from "./admin-settings.service";
import { resendActivityWhere } from "./mail-resend";
import { SendMailDto } from "./mail-settings.dto";
import { logDelivery } from "../../worker/mail-delivery";

describe("ST-08 gửi và gửi lại", () => {
  it("rejects missing subjects even when bypassing the form", () => {
    const mail = Object.assign(new SendMailDto(), {
      id: "test",
      to: ["test@example.invalid"],
      cc: [],
      bcc: [],
      subject: "   ",
      html: "",
    });
    expect(validateSync(mail).map((e) => e.property)).toEqual(["subject"]);
    mail.subject = "QA";
    expect(validateSync(mail)).toHaveLength(0);
  });
  it("applies inclusive Vietnam calendar days before the history limit", () => {
    expect(resendActivityWhere({ from: "2026-12-31", to: "2027-01-01", action: "disabled" })).toMatchObject({
      action: "mail.resend.updated",
      createdAt: { gte: new Date("2026-12-30T17:00:00Z"), lt: new Date("2027-01-01T17:00:00Z") },
      afterValue: { path: ["enabled"], equals: false },
    });
    expect(() => resendActivityWhere({ from: "2026-02-29" })).toThrow();
    expect(() => resendActivityWhere({ from: "2026-03-01", to: "2026-02-01" })).toThrow();
  });
  it("records partial SMTP rejection as non-replayable without exposing BCC", async () => {
    const service = Object.assign(Object.create(AdminSettingsService.prototype), {
      ensureSmtpSetting: async () => ({ payload: { enabled: true } }),
      readSmtpPayload: (p: unknown) => p,
      getMissingRequiredSmtpFields: () => [],
      createSmtpTransport: () => ({
        sendMail: async () => ({ accepted: ["ok@example.invalid"], rejected: ["private@example.invalid"] }),
      }),
    }) as AdminSettingsService;
    const result = await service.sendEmail({
      to: "ok@example.invalid",
      bcc: ["private@example.invalid"],
      subject: "QA",
      html: "",
      text: "",
    });
    expect(result).toEqual({ sent: false, reason: "smtp_partial" });
    const create = jest.fn();
    await logDelivery(
      { adminSetting: { findUnique: async () => null }, auditLog: { create } } as never,
      "approval.workflow_email",
      "ok@example.invalid",
      result,
      { id: "q", time: 1, attempt: 1 },
    );
    const { data } = create.mock.calls[0][0];
    expect(data.action).toBe("mail.failed");
    expect(data.afterValue.reason).toContain("một phần");
    expect(data.afterValue).not.toHaveProperty("retryable");
    expect(JSON.stringify(data)).not.toContain("private@example.invalid");
  });
  it.each([
    ["active", "active", false, true],
    ["active", "archived", false, false],
    ["active", "active", true, false],
    ["locked", "active", false, false],
  ])(
    "checks current grant (account %s, group %s, revoked %s) before loading a sender",
    async (status, group, revoked, allowed) => {
      const key = "system.accounts.manage";
      const findUnique = jest.fn().mockResolvedValue({ payload: [] });
      const db = {
        userAccount: {
          findUnique: async () => ({
            id: "qa",
            accountStatus: status,
            adminRole: "user",
            permissionGroup: { permissions: [key], status: group },
            customPermissionsEnabled: true,
            customRevokedPermissions: revoked ? [key] : [],
          }),
        },
        permissionDefinition: { findMany: async () => [{ key }] },
        adminSetting: { findUnique },
      };
      const svc = new MailAccountsService(db as never, {} as never, {} as never, {} as never);
      await expect(
        svc.replayTest("log", "sender", "qa", "qa@example.invalid", { firstFailure: 1, resends: 1 }),
      ).rejects.toMatchObject({ status: 409 });
      expect(findUnique).toHaveBeenCalledTimes(allowed ? 1 : 0);
    },
  );
});
