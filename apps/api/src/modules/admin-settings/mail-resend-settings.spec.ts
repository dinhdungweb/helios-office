import { ForbiddenException } from "@nestjs/common";
import { validateSync } from "class-validator";
import { MailAccountsService } from "./mail-accounts.service";
import { defaultResend, ResendFilterDto, resendActivityWhere } from "./mail-resend";

describe("ST-08 resend settings", () => {
  const stored = { ...defaultResend, attempts: 5, enabled: true, since: 123 };
  const unsaved = { enabled: false, attempts: 1, delay: 5, hours: 6, batch: 20 };
  function fixture() {
    const tx = {
      $executeRaw: jest.fn(),
      adminSetting: { findUnique: async () => ({ payload: stored }), upsert: jest.fn() },
      auditLog: { create: jest.fn() },
    };
    const db = { $transaction: jest.fn((fn) => fn(tx)) };
    const service = new MailAccountsService(
      db as never,
      {} as never,
      {} as never,
      { contextFields: () => ({}) } as never,
    );
    return { db, tx, service };
  }

  it("keeps the last saved limits when switching off and audits the effective values", async () => {
    const { tx, service } = fixture();
    const user = { account: { id: "qa", adminRole: "system_admin" } } as never;
    const result = await service.configureResend(unsaved, user);
    expect(result).toEqual({ ...stored, since: 0, enabled: false });
    expect(tx.adminSetting.upsert.mock.calls[0][0].update.payload).toEqual(result);
    expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({
      beforeValue: stored,
      afterValue: result,
      action: "mail.resend.updated",
      actorAccountId: "qa",
    });
  });
  it("does not write for a sender without settings permission", async () => {
    const { db, service } = fixture();
    const user = { account: { effectivePermissionKeys: [] } } as never;
    await expect(service.configureResend(unsaved, user)).rejects.toThrow(ForbiddenException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it("classifies both switch directions as edits and rejects unsupported filters", () => {
    expect(resendActivityWhere({ action: "update" })).toEqual(resendActivityWhere({}));
    expect(validateSync(Object.assign(new ResendFilterDto(), { action: "update" }))).toHaveLength(0);
    expect(validateSync(Object.assign(new ResendFilterDto(), { action: "any" }))).toHaveLength(1);
    for (const action of ["create", "delete", "status"] as const) {
      expect(validateSync(Object.assign(new ResendFilterDto(), { action }))).toHaveLength(0);
      expect(resendActivityWhere({ action })).toMatchObject({ id: { in: [] } });
    }
  });
});
