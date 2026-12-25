import { ContractTemplatesService } from "./contract-templates.service";
import { ForbiddenException, ValidationPipe } from "@nestjs/common";
import {
  attributes,
  checkRule,
  matchesRule,
  warningBody,
  warningPlainText,
  WarningDto,
  type WarningRow
} from "./contract-warning-rules";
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
    for (const condition of [
      { ...state, field: "basicSalary" },
      { ...base, offset: 100000 },
      { ...base, extra: 1 },
      [base]
    ]) {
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
    const email = renderNotificationEmail({
      title: "qa",
      recipientName: "a",
      webOrigin: "https://example.invalid",
      richBody
    });
    expect(email.html).toContain("<b>A &lt;B&gt;</b>");
    expect(email.html).not.toContain("script");
  });
});
function fixture() {
  const rule = {
    ...dto,
    id: "rule",
    definition: dto,
    updatedAt: new Date(today),
    scannedAt: null,
    matches: {},
    deliveredOn: null
  };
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
    userAccount: {
      findMany: async () => ["reader", "outside"].map((id) => ({ id, employee: { id }, adminRole: "user" }))
    }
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
  it("refreshes intraday matches without reopening a completed delivery window", async () => {
    const { svc, rule, db, notify } = fixture();
    rule.definition = { ...dto, until: "18:00" };
    await svc.scan(new Date(today + "T02:51:00Z"));
    expect(rule.matches).toEqual({ ct: [0] });
    db.contract.findMany.mockResolvedValue([]);
    await svc.scan(new Date(today + "T03:50:59Z"));
    expect(rule.matches).toEqual({ ct: [0] });
    await svc.scan(new Date(today + "T03:51:00Z"));
    expect(rule.matches).toEqual({});
    expect(rule.deliveredOn).toBe(today);
    db.contract.findMany.mockResolvedValue([row]);
    await svc.scan(new Date(today + "T04:51:00Z"));
    await svc.scan(new Date(today + "T04:52:00Z"));
    expect(rule.matches).toEqual({ ct: [0] });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(db.contract.findMany).toHaveBeenCalledTimes(3);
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
    auditLog: {
      createMany: jest.fn().mockResolvedValueOnce({ count: 1 }).mockResolvedValue({ count: 0 }),
      count: async () => 0
    },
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

describe("CT-13 Trial formula editor", () => {
  const terms = [
    { sign: "+", value: "today" },
    { sign: "+", unit: "month", value: "2" },
    { sign: "-", unit: "day", value: "1" }
  ];
  const date = { ...base, offset: 0, formulas: [{ terms }] };
  function validate(c: typeof date) {
    const rule = { ...config, groups: [{ all: [c] }] };
    checkRule({ ...dto, settings: [rule] });
    return rule;
  }
  it("keeps the QA 154 expression and compares both endpoints independently", () => {
    const s = validate(date);
    expect(matchesRule(s, { endDate: "2027-02-24" }, today)).toBe(true);
    expect(matchesRule(s, { endDate: "2027-02-25" }, today)).toBe(false);
    const between = validate({
      ...date,
      op: "between",
      values: ["today", "today"],
      formulas: [{ terms: terms.slice(0, 1) }, { terms }]
    });
    for (const [endDate, expected] of [
      ["2026-12-24", false],
      [today, true],
      ["2027-02-24", true],
      ["2027-02-25", false]
    ] as const)
      expect(matchesRule(between, { endDate }, today)).toBe(expected);
  });
  it("handles leap days, missing dates, month bounds, ranges and negative hours", () => {
    const s = validate({
      ...date,
      op: "eq",
      formulas: [
        { terms: [terms[0], { sign: "+", unit: "month", value: "1" }, { sign: "-", unit: "hour", value: "1" }] }
      ]
    });
    expect(matchesRule(s, { endDate: "2024-02-28" }, "2024-01-31")).toBe(true);
    const span = { sign: "+", unit: "range", value: "2024-02-28", until: "2024-03-01" };
    const range = validate({ ...date, op: "eq", formulas: [{ terms: [terms[0], span] }] });
    expect(matchesRule(range, { endDate: "2026-12-27" }, today)).toBe(true);
    expect(
      matchesRule(
        validate({ ...date, values: ["start"], formulas: [{ terms: [{ sign: "+", value: "start" }] }] }),
        { endDate: today, startDate: null },
        today
      )
    ).toBe(false);
  });
  it("uses both sides of numeric expressions and never treats missing fields as zero", () => {
    const all = [
      {
        ...date,
        fn: "MONTH",
        op: "eq",
        formulas: [
          {
            terms: [
              { ...terms[0], fn: "MONTH" },
              { sign: "-", value: "fileCount" }
            ]
          }
        ]
      },
      {
        ...date,
        field: "exchangeRate",
        fn: "ROUND",
        op: "eq",
        values: ["3"],
        formulas: [
          {
            terms: [
              { sign: "+", value: "3" },
              { sign: "+", value: "1.6", fn: "ROUND" }
            ]
          }
        ]
      }
    ];
    const s = { ...config, groups: [{ all }] };
    checkRule({ ...dto, settings: [s] });
    expect(matchesRule(s, { endDate: "2026-11-11", fileCount: "1", exchangeRate: "4.7" }, today)).toBe(true);
    expect(matchesRule(s, { endDate: today, exchangeRate: "4.7" }, today)).toBe(false);
  });
  it("rejects unknown operations, oversized or invalid intervals and mismatched operands", async () => {
    for (const value of ["0", "-1", "01", "100000", "1.2", "salary", "1;alert()"]) {
      expect(() => validate({ ...date, formulas: [{ terms: [terms[0], { ...terms[1], value }] }] })).toThrow();
    }
    expect(() => validate({ ...date, offset: 2 })).toThrow();
    expect(() => validate({ ...date, values: ["first"] })).toThrow();
    const pipe = new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true });
    const parse = (entries: unknown[]) =>
      pipe.transform(
        { ...dto, settings: [{ ...config, groups: [{ all: [{ ...date, formulas: [{ terms: entries }] }] }] }] },
        { type: "body", metatype: WarningDto }
      );
    await expect(parse(terms)).resolves.toBeInstanceOf(WarningDto);
    for (const entries of [
      [{ sign: "*", value: "today" }],
      [{ ...terms[0], eval: "x" }],
      Array(33).fill(terms[0]),
      [null]
    ])
      await expect(parse(entries)).rejects.toThrow();
  });
});
describe("CT-13 restricted roles and rich mail", () => {
  it("separates metadata, creation and management from result scope", async () => {
    const { svc, scopes } = fixture();
    const actor = (role: string) => ({
      ...viewer,
      account: { ...viewer.account!, effectivePermissionKeys: ["permission.automation-alerts." + role] }
    });
    expect((await svc.list(actor("view")))[0].settings).toEqual([]);
    await expect(svc.options(actor("view"))).rejects.toThrow(ForbiddenException);
    await expect(svc.change(actor("view"), null, dto)).rejects.toThrow(ForbiddenException);
    await expect(svc.change(actor("create"), "rule", dto)).rejects.toThrow(ForbiddenException);
    await expect(svc.change(actor("create"), "rule")).rejects.toThrow(ForbiddenException);
    await expect(svc.list(actor("create"))).rejects.toThrow(ForbiddenException);
    expect((await svc.list(actor("manage")))[0].settings).toHaveLength(1);
    scopes.grantsFor.mockResolvedValue([]);
    await expect(svc.results(actor("manage"))).rejects.toThrow(ForbiddenException);
  });
  it("preserves table and inline styles while blocking remote assets, active content and tokens in links", () => {
    const richBody = warningBody(
      '<table><tr><td style="color:#123456;background-image:url(https://example.invalid);text-align:center"><span style="font-size:18px">{personnel_name}</span></td></tr></table><a href="https://example.invalid/{code}">a</a><a href="javascript:alert(0)">b</a><img src="x"><script>x()</script>',
      row,
      true
    );
    const { html } = renderNotificationEmail({
      title: "QA",
      recipientName: "QA",
      richBody,
      webOrigin: "https://example.invalid"
    });
    expect(html).toContain("<table");
    expect(html).toContain("color:#123456");
    expect(html).toContain("font-size:18px");
    expect(html).toContain("A &lt;B&gt;");
    expect(html).not.toMatch(/href=|javascript:|background-image|<img|<script/);
  });
});

describe("CT-13 template functions", () => {
  it("resolves text, date and list expressions, including nested calls", () => {
    expect(warningBody("{upper(personnel_name)} {Month(date_finish)} {date_diff(date_start,date_finish)}", row)).toBe(
      "A <B> 12 27 Ngày"
    );
    expect(warningBody("{sum(allowance.money)}", row, false, { "allowance.money": "12,000\n8,000" })).toBe("20000");
    expect(warningBody("{sum(allowance.money)}", row, false, { "allowance.money": "******" })).toBe("******");
    expect(warningBody("{upper(lower(personnel_name))}", row, true)).toBe("A &lt;B&gt;");
  });
  it.each([false, true])(
    "checks pay scope before applying direct, dynamic and nested salary tokens (%s)",
    async (permitted) => {
      const contract = {
        id: "ct",
        status: "active",
        employee: { id: "e", fullName: "QA" },
        permissions: { canViewSalary: permitted },
        salary: { basicSalary: 1276543 },
        contractType: { name: "QA" },
        appendices: [],
        salaryProfiles: [
          {
            effectiveFrom: "2026-06-01",
            sourceId: "ct",
            sourceType: "contract",
            lines: [
              { componentId: "pay", amount: 1276543, kind: "salary", name: "QA" },
              { componentId: "meal", amount: 120000, kind: "allowance", name: "QA" }
            ]
          }
        ]
      };
      const contracts = { detail: jest.fn(async () => contract) };
      const db = {
        salaryComponent: {
          findMany: async () => [
            { id: "pay", catalogNumber: 4 },
            { id: "meal", catalogNumber: 5 }
          ]
        },
        contractComponentSettings: { count: async () => 1 }
      };
      const service = new ContractTemplatesService(
        db as never,
        contracts as never,
        {} as never,
        {} as never,
        {} as never
      );
      const values = await service.warningValues(
        viewer,
        "ct",
        ["salary", "salary_4", "allow_5", "total_salary", "allowance.money"],
        today
      );
      expect(contracts.detail).toHaveBeenCalledWith(viewer, "ct");
      expect(
        warningBody("{salary} {salary_4} {allow_5} {total_salary} {sum(allowance.money)}", row, false, values)
      ).toBe(permitted ? "1,276,543 1,276,543 120,000 1,396,543 120000" : "****** ****** ****** ****** ******");
    }
  );
});

it("CT-13 keeps an existing date calculation when MONTH is selected", () => {
  const condition = {
    ...base,
    op: "eq",
    fn: "MONTH",
    offset: 0,
    formulas: [
      {
        terms: [
          { sign: "+", value: "today" },
          { sign: "+", value: "2", unit: "month" },
          { sign: "-", value: "1", unit: "day" }
        ]
      }
    ]
  };
  const setting = { ...config, groups: [{ all: [condition] }] };
  checkRule({ ...dto, settings: [setting] });
  expect(matchesRule(setting, { endDate: "2027-02-20" }, today)).toBe(true);
  expect(matchesRule(setting, { endDate: "2027-03-01" }, today)).toBe(false);
});

describe("CT-13 advanced notification keywords", () => {
  const period = (
    start: string,
    end: string,
    tag = "date_diff_text(date_start,date_finish,năm,tháng,ngày,ymd_comma)"
  ) => warningBody("{" + tag + "}", { ...row, startDate: new Date(start), endDate: new Date(end) });

  it("distinguishes inclusive duration from date differences and offsets", () => {
    expect(period("2026-04-10", "2027-04-09")).toBe("1 năm");
    expect(period("2026-04-10", "2027-04-30")).toBe("1 năm, 21 ngày");
    expect(period("2026-04-10", "2026-04-10")).toBe("1 ngày");
    expect(period("2098-06-01", "2098-07-31")).toBe("2 tháng");
    expect(period("2026-04-10", "2027-10-10", "date_diff_text(date_start,date_finish,y,m,d,dmy_comma)")).toBe(
      "1 d, 6 m, 1 y"
    );
    expect(warningBody("{date_diff(date_start,date_finish,3)}", row)).toBe("30 Ngày");
    expect(warningBody("{date_diff_text(date_start,date_finish)}", { ...row, endDate: null })).toBe("");
    expect(warningBody("{date_diff_text('31/02/2026',date_finish)}", row)).toBe("");
    for (const [unit, result] of Object.entries({ y: 1, m: 16, d: 496, ym: 4, md: 9, yd: 131 }))
      expect(period("2026-08-22", "2027-12-31", "date_diff_part(date_start,date_finish," + unit + ")")).toBe(
        String(result)
      );
  });

  it("formats dates in English and extracts multiline properties as literal values", () => {
    expect(
      warningBody("{date_format(date_created,'F jS, Y')} {date_format(date_created,'D l M')}", row, false, {
        date_created: "25/12/2026"
      })
    ).toBe("December 25th, 2026 Fri Friday Dec");
    expect(
      warningBody("{upper(prop(desc_contract,size))}", row, false, {
        desc_contract: "nosize:a\r\nsize: xl:2\nweight:10kg"
      })
    ).toBe("XL:2");
    expect(
      warningBody("{short_department(department_full_all)}", row, false, { department_full_all: "A › B › C" })
    ).toBe("C");
  });

  it("renders table rows once, keeps totals separate, and never reveals the number of hidden components", () => {
    const html =
      "<table><tr><td>{allowance.allow_id}</td><td>{allowance.money}</td></tr><tr><td>{sum(allowance.money)}</td></tr></table>";
    const rendered = warningBody(html, row, true, {
      "allowance.allow_id": "A & <B>\n{salary}",
      "allowance.money": "12,000\n8,000",
      salary: "999"
    });
    expect(rendered).toBe(
      "<table><tr><td>A &amp; &lt;B&gt;</td><td>12,000</td></tr><tr><td>{salary}</td><td>8,000</td></tr><tr><td>20000</td></tr></table>"
    );
    expect(warningPlainText(rendered)).toBe("A & <B>\t12,000\n{salary}\t8,000\n20000");
    expect(
      warningPlainText(warningBody(html, row, true, { "allowance.allow_id": "******", "allowance.money": "******" }))
    ).toBe("******\t******\n******");
    expect(warningPlainText("<p>One<br />Two</p><p>&amp;lt;</p>")).toBe("One\nTwo\n&lt;");
  });

  it("uses the same current-contract choice for the filter and for the recipient", async () => {
    const { rule, svc, notify } = fixture();
    rule.definition = {
      ...dto,
      settings: [{ ...config, inApp: { ...message, body: "{is_last_contract} {HOUR_NOW}:{MINUTE_NOW}" } }]
    };
    await svc.scan(new Date(today + "T02:51:00Z"));
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ body: "Có 09:51" }), expect.anything());
  });
});

describe("CT-13 linked records", () => {
  it("projects company fields and approved steps only after resolving the contract as the recipient", async () => {
    const employee = { id: "qa", fullName: "QA", startDate: new Date("2025-01-01"), department: { id: "qa" } };
    const detail = { ...row, employee, permissions: { canViewSalary: false }, contractType: {}, appendices: [] };
    const contracts = { detail: jest.fn(async () => detail) };
    const db = {
      contract: { findFirst: jest.fn(async () => detail) },
      adminSetting: {
        findUnique: async () => ({
          payload: {
            legalRepresentative: [{ id: "representative-name", value: "QA Rep" }],
            contactInfo: [
              { id: "hotline", value: "QA Tel" },
              { id: "other", value: "hidden" }
            ]
          }
        })
      },
      department: {
        findMany: async () => [
          { id: "qa", name: "QA", parentId: "company", departmentType: "division", code: "D" },
          { id: "company", name: "Company", permissionStructure: "company", code: "C" }
        ]
      },
      auditLog: { findFirst: async () => ({ afterValue: { requestId: "approval" } }) },
      request: {
        findFirst: jest.fn(async () => ({
          round: 2,
          steps: [
            { round: 1, status: "approved", name: "old" },
            { round: 2, status: "approved", name: "done", dueAt: new Date("2026-12-24T03:00:00Z") }
          ]
        }))
      }
    };
    const service = new ContractTemplatesService(
      db as never,
      contracts as never,
      {} as never,
      {} as never,
      {} as never
    );
    const tokens = [
      "state_code",
      "department_full_all",
      "represen_name",
      "represen_phone",
      "app_approval_current_node_deadline",
      "app_approval_status_step"
    ];
    const result = await service.warningValues(viewer, "ct", tokens, today);
    expect(result).toEqual({
      state_code: "D",
      department_full_all: "Company › QA",
      represen_name: "QA Rep",
      represen_phone: "QA Tel",
      app_approval_current_node_deadline: "24/12/2026, 10:00",
      app_approval_status_step: "done"
    });
    expect(db.request.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "approval",
          status: "approved",
          type: "labor_contract",
          payload: { path: ["contractId"], equals: "ct" }
        }
      })
    );
    contracts.detail.mockRejectedValueOnce(new ForbiddenException());
    await expect(service.warningValues(viewer, "ct", tokens, today)).rejects.toThrow(ForbiddenException);
    expect(db.contract.findFirst).toHaveBeenCalledTimes(1);
  });
});
