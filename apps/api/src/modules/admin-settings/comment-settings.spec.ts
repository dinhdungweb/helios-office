import { COMMENT_SETTINGS_KEY } from "../../common/discussion/comment-settings";
import { AdminSettingsService } from "./admin-settings.service";

describe("ST-03 / WP-06 comment settings", () => {
  it("reads the Trial default without writes and audits a global update in the same transaction", async () => {
    const adminSetting = { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn() };
    const auditLog = { create: jest.fn() };
    const db = { adminSetting, $transaction: jest.fn(fn => fn({ adminSetting, auditLog })) };
    const service = new AdminSettingsService(db as never, {} as never, {} as never, { contextFields: () => ({}) } as never);
    await expect(service.getCommentSettings()).resolves.toEqual({ commentEditLimitHours: 24 });
    expect(adminSetting.upsert).not.toHaveBeenCalled();
    const payload = { commentEditLimitHours: 2 };
    await expect(service.updateCommentSettings(payload, "admin")).resolves.toEqual(payload);
    expect(adminSetting.upsert.mock.calls[0][0]).toMatchObject({
      where: { key: COMMENT_SETTINGS_KEY }, create: { payload }, update: { payload }
    });
    expect(auditLog.create.mock.calls[0][0].data).toMatchObject({
      actorId: "admin", action: "admin_setting.comments.update", entityId: COMMENT_SETTINGS_KEY,
      beforeValue: { commentEditLimitHours: 24 }, afterValue: payload
    });
    adminSetting.findUnique.mockResolvedValue({ payload });
    await expect(service.getCommentSettings()).resolves.toEqual(payload);
  });
});
