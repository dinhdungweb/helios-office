import { MailAccountsService } from "./mail-accounts.service";
import { MailResendScheduler } from "./mail-resend.scheduler";
import * as smtp from "./mail-transport";
import { defaultResend } from "./mail-resend";

const minute = 60000;
const since = Date.parse("2026-12-28T12:18:50+07:00");
const policy = { enabled: true, since, hours: 6, attempts: 1, delay: 5, batch: 20 };
const adminSetting = { findUnique: async () => ({ payload: policy }) };

describe("ST-08 delivery and automatic retry", () => {
  afterEach(() => jest.restoreAllMocks());
  it("returns both snapshots from the same change, even for filtered history", async () => {
    const findMany = jest.fn().mockResolvedValue([
      {
        beforeValue: defaultResend,
        afterValue: policy,
        createdAt: new Date(since),
        actorAccount: { displayName: "QA" },
      },
    ]);
    const mail = new MailAccountsService(
      { adminSetting, auditLog: { findMany } } as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const result = await mail.resendSettings({ action: "enabled" });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({ beforeValue: true, afterValue: true }),
      }),
    );
    expect(result.history).toEqual([{ before: defaultResend, value: policy, date: new Date(since), by: "QA" }]);
  });

  it.each([
    ["EDNS", "Không kết nối được tới máy chủ gửi thư"],
    ["ECONNREFUSED", "Không kết nối được tới máy chủ gửi thư"],
    ["private@example.invalid", "Máy chủ không chấp nhận thư hoặc không thể kết nối"],
    ["EAUTH", "Máy chủ không chấp nhận thư hoặc không thể kết nối"],
  ])("classifies %s without exposing the SMTP response", async (code, reason) => {
    jest.spyOn(smtp, "transport").mockResolvedValue({
      sendMail: jest.fn().mockRejectedValue({ code, message: "private@example.invalid" }),
    } as never);
    const create = jest.fn();
    const db = {
      adminSetting: {
        findUnique: async () => ({ payload: [{ id: "a", fromEmail: "qa@example.invalid", grants: ["user:q"] }] }),
      },
      userAccount: { findUniqueOrThrow: async () => ({ id: "q" }) },
      auditLog: { create },
    };
    const mail = new MailAccountsService(db as never, {} as never, {} as never, { contextFields: () => ({}) } as never);
    await expect(
      mail.send(
        {
          id: "a",
          to: ["to@example.invalid"],
          cc: [],
          bcc: ["private@example.invalid"],
          subject: "QA",
          html: "<p>QA</p>",
        },
        { account: { id: "q", effectivePermissionKeys: [] } } as never,
      ),
    ).rejects.toMatchObject({ status: 400 });
    const log = create.mock.calls[0][0].data;
    expect(log.afterValue).toMatchObject({ reason, retryable: false });
    expect(log.afterValue.smtpCode).toBe(code.includes("@") ? undefined : code);
    expect(JSON.stringify(log)).not.toContain("private@example.invalid");
  });

  it("waits for the next ten-minute boundary and cancels the timer at shutdown", async () => {
    jest.useFakeTimers({ now: since });
    const scheduler = new MailResendScheduler({} as never, {} as never);
    const run = jest.spyOn(scheduler, "run").mockResolvedValue(0);
    try {
      scheduler.onModuleInit();
      await jest.advanceTimersByTimeAsync(69999);
      expect(run).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      expect(run).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(10 * minute);
      expect(run).toHaveBeenCalledTimes(2);
      scheduler.onApplicationShutdown();
      await jest.advanceTimersByTimeAsync(10 * minute);
      expect(run).toHaveBeenCalledTimes(2);
    } finally {
      scheduler.onApplicationShutdown();
      jest.useRealTimers();
    }
  });
});

it("excludes superseded attempts from totals, tab filters and subsequent pages without deleting audit rows", async () => {
  const auditLog = { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) };
  const db = {
    auditLog,
    $queryRaw: async () => [{ id: "old" }],
    userPreference: { findUnique: async () => ({ value: [{ id: "tab-test", groups: [], base: "failed" }] }) },
  };
  const user = { account: { id: "qa", adminRole: "system_admin" } } as never;
  const mail = new MailAccountsService(db as never, {} as never, {} as never, {} as never);
  await mail.history(2, "tab-test", user);
  const id = { notIn: ["old"] };
  expect(auditLog.count).toHaveBeenCalledTimes(3);
  for (const [query] of auditLog.count.mock.calls) expect(query.where.id).toEqual(id);
  expect(auditLog.findMany.mock.calls[0][0]).toMatchObject({ where: { id }, skip: 50, take: 50 });
});
