import { ForbiddenException, ValidationPipe } from "@nestjs/common";
import { attributes, checkRule, matchesRule, warningBody, WarningDto, type WarningRow } from "./contract-warning-rules";
import { ContractWarningsService } from "./contract-warnings.service";
import { renderNotificationEmail } from "../notifications/notification-email";
import type { AuthenticatedUser } from "../auth/auth.types";

const today = "2026-12-25";
const base = { field: "endDate", op: "lte", values: ["today"], offset: 3, unit: "day" };
const state = { field: "status", op: "in", values: ["active"], offset: 0, unit: "day" };
const message = { recipients: ["owner", "user:reader", "user:outside"], body: "{personnel_code} {date_finish}" };
const config = {
  groups: [{ all: [state, base] }],
  color: "#ffb300",
  background: "",
  inApp: message,
  email: { recipients: [], body: "" }
};
const dto = { title: "QA", description: "", settings: [config], from: "09:51", until: "10:00" };
const row = {
  id: "ct",
  employeeId: "qa",
  employee: { fullName: "A <B>", code: "QA", departmentId: "dep", userAccountId: "reader", department: { name: "QA" } },
  _count: { appendices: 0 },
  status: "active",
  startDate: new Date("2026-12-01"),
  endDate: new Date("2026-12-28"),
  createdAt: new Date("2026-12-24T17:01:00Z")
} as unknown as WarningRow;
const viewer = { account: { id: "reader", adminRole: "user" } } as AuthenticatedUser;
describe("CT-13 warning filters", () => {
  it.each([
    ["2026-12-24", false],
    ["2026-12-25", true],
    ["2026-12-28", true],
    ["2026-12-29", false],
    [null, false]
  ] as const)("checks inclusive day boundaries %s", (end, expected) => {
    const values = attributes({ ...row, endDate: end ? new Date(end) : null }, today);
    expect(values.createdAt).toBe(today);
    expect(matchesRule(config, values, today)).toBe(expected);
  });
  it.each(["terminated", "superseded"])("excludes %s contracts", (status) =>
    expect(matchesRule(config, attributes({ ...row, status }, today), today)).toBe(false)
  );
  it("compares a clamped month and an inclusive fixed range in separate OR groups", () => {
    const s = {
      ...config,
      groups: [
        { all: [{ ...base, offset: 1, op: "eq", unit: "month" }] },
        { all: [{ ...base, offset: 0, op: "between", values: ["2024-03-03", "2024-03-04"] }] }
      ]
    };
    for (const [endDate, ok] of [
      ["2024-02-29", true],
      ["2024-03-01", false],
      ["2024-03-04", true]
    ] as const)
      expect(matchesRule(s, { endDate }, "2024-01-31")).toBe(ok);
  });
  it("supports YEAR and date to date checks", () => {
    const s = {
      ...config,
      groups: [
        {
          all: [
            { ...base, fn: "YEAR", op: "eq", values: ["2026"] },
            { ...base, values: ["startDate"], op: "gt" }
          ]
        }
      ]
    };
    expect(matchesRule(s, attributes(row, today), today)).toBe(true);
  });
  it("rejects invalid dates, windows, empty recipient messages and unsupported fields", async () => {
    expect(() => checkRule({ ...dto, from: "22:55" })).toThrow();
    expect(() => checkRule({ ...dto, settings: [{ ...config, inApp: { ...message, body: " " } }] })).toThrow();
    expect(() =>
      checkRule({ ...dto, settings: [{ ...config, groups: [{ all: [{ ...base, values: ["2026-02-29"] }] }] }] })
    ).toThrow();
    const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });
    for (const condition of [{ ...state, field: "basicSalary" }, { ...base, offset: 100000 }, { ...base, extra: 1 }, [base]]) {
      await expect(
        pipe.transform(
          { ...dto, settings: [{ ...config, groups: [{ all: [condition] }] }] },
          { type: "body", metatype: WarningDto }
        )
      ).rejects.toThrow();
    }
  });
  it("keeps formatting while escaping values and dropping active tags", () => {
    const richBody = warningBody("<b>{personnel_name}</b><script>x()</script>", row, true);
    const email = renderNotificationEmail({ title: "qa", recipientName: "a", webOrigin: "https://example.invalid", richBody });
    expect(email.html).toContain("<b>A &lt;B&gt;</b>");
    expect(email.html).not.toContain("script");
  });
});
function fixture() {
  const rule = { ...dto, id: "rule", definition: dto, updatedAt: new Date(today), scannedAt: null, matches: {}, deliveredOn: null };
  const db = {
    contractWarning: {
      findMany: async () => [rule],
      count: async () => 1,
      updateMany: jest.fn(async ({ data }) => {
        Object.assign(rule, data);
        return { count: 1 };
      })
    },
    contract: { findMany: jest.fn(async () => [row]) },
    userAccount: { findMany: async () => ["reader", "outside"].map((id) => ({ id, employee: { id }, adminRole: "user" })) }
  };
  const scopes = {
    viaEmployee: () => ({ employee: { departmentId: "dep" } }),
    resolve: async (user: AuthenticatedUser) => ({
      level: "department",
      departmentIds: [user.account?.id === "reader" ? "dep" : "other"],
      employeeIds: []
    }),
    grantsFor: jest.fn(async () => [1])
  };
  const notify = jest.fn();
  const svc = new ContractWarningsService(db as never, scopes as never, { notify } as never);
  return { rule, db, scopes, svc, notify };
}
describe("CT-13 worker and permissions", () => {
  it("scans before delivery, then sends once at the start of the local window, restricted to current scope", async () => {
    const { rule, svc, notify } = fixture();
    await svc.scan(new Date(today + "T02:50:00Z"));
    expect(rule.matches).toEqual({ ct: [0] });
    expect(notify).not.toHaveBeenCalled();
    await svc.scan(new Date(today + "T02:51:00Z"));
    await svc.scan(new Date(today + "T02:52:00Z"));
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ channel: "inApp", body: "QA 28/12/2026", recipients: { accountIds: ["reader"] } }),
      { jobId: "ct13-rule-ct-2026-12-25-inApp-reader" }
    );
  });
  it("does not send after the window", async () => {
    const { svc, notify } = fixture();
    await svc.scan(new Date(today + "T03:01:00Z"));
    expect(notify).not.toHaveBeenCalled();
  });
  it("rechecks read scope and disallows configuration even with a contract grant", async () => {
    const { svc, rule, db, scopes } = fixture();
    rule.matches = { ct: [0], other: [0] };
    await expect(svc.list(viewer)).rejects.toThrow(ForbiddenException);
    await expect(svc.options(viewer)).rejects.toThrow(ForbiddenException);
    await expect(svc.change(viewer, "rule")).rejects.toThrow(ForbiddenException);
    expect(await svc.results(viewer)).toEqual([
      { id: "rule", title: "QA", matches: [{ id: "ct", color: "#ffb300", background: "" }] }
    ]);
    expect(db.contract.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ employee: { departmentId: "dep" } }) })
    );
    scopes.grantsFor.mockResolvedValue([]);
    await expect(svc.results(viewer)).rejects.toThrow(ForbiddenException);
    await expect(svc.menu(viewer)).rejects.toThrow(ForbiddenException);
  });
});

it("installs list-only rules once without bringing deleted presets back", async () => {
  const tx = {
    auditLog: { createMany: jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 }), count: async () => 0 },
    contractWarning: { count: async () => 0, createMany: jest.fn() }
  };
  const db = { $transaction: async (work: (t: typeof tx) => unknown) => work(tx) };
  const service = new ContractWarningsService(db as never, {} as never, {} as never);
  await service.installPresets();
  await service.installPresets();
  expect(tx.contractWarning.createMany).toHaveBeenCalledTimes(1);
  const presets = tx.contractWarning.createMany.mock.calls[0][0].data;
  expect(presets).toHaveLength(2);
  for (const preset of presets) {
    expect(preset.definition.settings[0].email.recipients).toEqual([]);
    expect(preset.definition.settings[0].inApp.recipients).toEqual([]);
  }
});
