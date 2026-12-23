import {
  defaultLeavePolicy,
  type LeavePolicyConfiguration,
  type PolicyPerson,
  type PolicyOpening,
  type PolicyMovement,
} from "./leave-policy.types";
import {
  calculatePolicyYear,
  monthlyPolicyGrant,
  policyAdvance,
  policyFor,
  policySeniority,
  carryExpiry,
} from "./leave-policy-engine";
import { parseLeavePolicyConfiguration } from "./leave-policy-validation";
import { LeavePolicySettingsService } from "./leave-policy-settings.service";
const person = (patch: Partial<PolicyPerson> = {}): PolicyPerson => ({
  id: "qa",
  start: "2026-01-01",
  official: "2026-01-01",
  end: null,
  departmentIds: ["team", "company"],
  positionId: "dev",
  titleId: "staff",
  levelId: "l1",
  contracts: [
    {
      type: "official",
      typeId: "ct",
      start: "2026-01-01",
      end: null,
      probation: false,
    },
  ],
  leaves: [],
  attendance: [],
  employment: [],
  hasTermination: false,
  ...patch,
});
const setup = (
  patch: Partial<ReturnType<typeof defaultLeavePolicy>> = {},
  monthlyStartDay = 1,
) => {
  const p = {
    ...defaultLeavePolicy("qa-policy", "2026-01"),
    seniorityEnabled: false,
    ...patch,
  };
  return {
    p,
    config: { monthlyStartDay, policies: [p] } as LeavePolicyConfiguration,
  };
};
const empty: PolicyOpening = {
  annual: 0,
  seniority: 0,
  carryover: 0,
  carryExpiry: null,
};
const total = (result: ReturnType<typeof calculatePolicyYear>) =>
  Math.round(
    (result.closing.annual +
      result.closing.seniority +
      result.closing.carryover) *
      100,
  ) / 100;
describe("AT-35 effective and scoped leave policies", () => {
  it("requires all configured scope dimensions and uses the last matching effective version", () => {
    const { p, config } = setup({
      departments: ["company"],
      positions: ["dev"],
      titles: ["staff"],
      levels: ["l1"],
      employees: ["qa"],
      to: "2026-06",
    });
    expect(policyFor(config, person(), "2026-06")).toBe(p);
    expect(
      policyFor(config, person({ levelId: "other" }), "2026-06"),
    ).toBeNull();
    expect(policyFor(config, person(), "2026-07")).toBeNull();
    const newer = { ...p, id: "next", from: "2026-05", annualDays: 15 };
    expect(
      policyFor({ ...config, policies: [p, newer] }, person(), "2026-05"),
    ).toBe(newer);
  });
  it.each([
    ["2026-11", "2026-12", []],
    ["2026-01", null, []],
    ["2026-01", null, ["ct"]],
  ] as const)("matches Trial 13165 with a later department rule from %s through %s and types %j", (from, to, types) => {
    const { p, config } = setup({
      from: "2023-12", monthlyMode: "first", minimumWorkedDays: 20,
      cycleMonth: 7, cycleEndMonth: 6, cycleEndYear: "next",
      carryExpiry: "cycle:1", seniorityEnabled: true,
    });
    const extra = {
      ...defaultLeavePolicy("qa-department", from), to,
      departments: ["team"], contractTypes: [...types],
      advanceEnabled: true, advanceMode: "custom" as const,
      advanceDays: 2, advanceMinimumMonths: 1, advanceContracts: ["ct"],
    };
    const employee = person({
      start: "2020-01-01", official: "2020-01-01",
      contracts: [{ ...person().contracts[0], start: "2020-01-01" }],
    });
    const combined = { ...config, policies: [p, extra] };
    expect(policyFor(combined, employee, "2026-12")).toBe(p);
    expect(policyAdvance(combined, employee, "2026-12-16")).toBe(0);
    const closing = calculatePolicyYear(combined, employee, 2026, "2026-12-16", { ...empty, seniority: 1 }, []).closing;
    expect(closing).toMatchObject({ annual: 0, seniority: 1, carryover: 0 });
    const afterExpiry = { ...config, policies: [{ ...p, to: "2026-10" }, extra] };
    expect(policyFor(afterExpiry, employee, "2026-12")).toBe(extra);
    expect(policyAdvance(afterExpiry, employee, "2026-12-16")).toBe(2);
    expect(policyFor(afterExpiry, person({ departmentIds: ["other"] }), "2026-12")).toBeNull();
  });
  it("does not grant before contract maturity, then catches up probation months once", () => {
    const { config } = setup({
      contractTypes: ["ct"],
      startSource: "first_contract",
      minimumContractMonths: 2,
      accrueFrom: "probation",
    });
    expect(
      monthlyPolicyGrant(config, person(), "2026-02", "2026-02-28").annual,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(config, person(), "2026-03", "2026-03-01").annual,
    ).toBe(3);
    expect(
      monthlyPolicyGrant(config, person(), "2026-04", "2026-04-01").annual,
    ).toBe(1);
    expect(
      monthlyPolicyGrant(
        config,
        person({ contracts: [] }),
        "2026-03",
        "2026-03-31",
      ).annual,
    ).toBe(0);
  });
  it("enforces explicit contract types even when the date source is the employee hire date", () => {
    const { config } = setup({ contractTypes: ["other"], startSource: "hire" });
    expect(
      monthlyPolicyGrant(config, person(), "2026-01", "2026-01-31").annual,
    ).toBe(0);
  });
  it("honors cutoff, accumulated backfill and contract-start grants", () => {
    const staff = person({
      start: "2026-01-15",
      contracts: [
        {
          type: "official",
          typeId: "ct",
          start: "2026-01-15",
          end: null,
          probation: false,
        },
      ],
    });
    let { config } = setup();
    expect(
      monthlyPolicyGrant(config, staff, "2026-01", "2026-01-31").annual,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(config, staff, "2026-02", "2026-02-01").annual,
    ).toBe(2);
    config = setup({ grantOnContractStart: true }).config;
    expect(
      monthlyPolicyGrant(config, staff, "2026-01", "2026-01-15").annual,
    ).toBe(1);
    const official = person({
      start: "2026-01-01",
      contracts: [
        {
          type: "official",
          typeId: "ct",
          start: "2026-03-15",
          end: null,
          probation: false,
        },
      ],
    });
    config = setup({
      contractTypes: ["ct"],
      startSource: "first_contract",
      grantOnContractStart: true,
    }).config;
    expect(
      monthlyPolicyGrant(config, official, "2026-03", "2026-03-14").annual,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(config, official, "2026-03", "2026-03-15").annual,
    ).toBe(3);
  });
  it.each([
    ["05-21", "07-21", "accumulate", false, "08-07", 4],
    ["05-21", "07-21", "exclude_contract_month", false, "08-07", 3],
    ["05-15", "07-15", "exclude_contract_month", false, "08-07", 3],
    ["05-10", "07-21", "exclude_contract_month", false, "08-07", 4],
    ["05-21", "07-21", "discard", false, "08-07", 1],
    ["08-10", "10-11", "exclude_contract_month", false, "10-07", 3],
    ["08-10", "10-11", "exclude_contract_month", true, "10-11", 3],
    ["08-17", "10-18", "exclude_contract_month", false, "10-31", 0],
    ["08-17", "10-18", "exclude_contract_month", false, "11-07", 3],
    ["08-17", "10-18", "exclude_contract_month", true, "10-18", 2],
    ["08-17", "10-18", "exclude_contract_month", true, "11-07", 1],
  ] as const)("Trial cutoff examples %s / %s %s immediate=%s at %s",
    (start, signed, previousMonths, grantOnContractStart, day, expected) => {
      const { config } = setup({ contractTypes: ["ct"], grantDay: "7", previousMonths, grantOnContractStart });
      const staff = person({ start: "2026-" + start, contracts: [{ ...person().contracts[0], start: "2026-" + signed }] });
      const date = "2026-" + day, month = date.slice(0, 7);
      const result = monthlyPolicyGrant(config, staff, month, date);
      expect(result.annual).toBe(expected);
      if (expected) {
        expect(result.date).toBe(date);
        const before = new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10);
        expect(monthlyPolicyGrant(config, staff, month, before).annual).toBe(0);
        const ledger = calculatePolicyYear(config, staff, 2026, date, empty, []);
        expect(ledger.entries["grant:" + month + ":annual"]).toMatchObject({ amount: expected, date });
      }
    });
  it.each([["2026-01-13", 1], ["2026-01-14", 0]] as const)(
    "AT-34/35 counts the inclusive 30-day unpaid threshold across years through %s",
    (to, expected) => {
      const { config } = setup({ from: "2025-01", longUnpaidExcluded: true,
        longUnpaidLeaveCutoff: null, longUnpaidReturnCutoff: null });
      const staff = person({ start: "2025-01-01", leaves: [{
        from: "2025-12-16", to, date: "2025-12-16", units: 1, code: "KL",
        paid: false, deductsBalance: false, maternity: false,
      }] });
      expect(["2025-12", "2026-01", "2026-02"].map(month =>
        monthlyPolicyGrant(config, staff, month, "2026-02-28").annual
      )).toEqual([expected, expected, 1]);
    });
  it.each([
    { paid:true, maternity:false, excluded:false, annual:1 },
    { paid:false, maternity:false, excluded:false, annual:0 },
    { paid:false, maternity:true, excluded:false, annual:1 },
    { paid:true, maternity:true, excluded:true, annual:0 },
  ])("AT-35 separates unpaid and maternity exclusions %#", ({paid,maternity,excluded,annual}) => {
    const {config}=setup({longUnpaidExcluded:true, maternityExcluded:excluded,
      longUnpaidLeaveCutoff:null, longUnpaidReturnCutoff:null,
      maternityLeaveCutoff:null, maternityReturnCutoff:null});
    const staff=person({leaves:[{from:"2026-03-01",to:"2026-03-30",date:"2026-03-01",
      paid,maternity,deductsBalance:false,units:1,code:"QA"}]});
    expect(["2026-02","2026-03","2026-04"].map(month =>
      monthlyPolicyGrant(config,staff,month,"2026-04-30").annual)).toEqual([1,annual,1]);
  });
  it("conserves fractional yearly totals and front-loads only the first cycle month", () => {
    let { config } = setup({ annualDays: 13 });
    expect(
      total(
        calculatePolicyYear(config, person(), 2026, "2026-12-31", empty, []),
      ),
    ).toBe(13);
    config = setup({ annualDays: 15, monthlyMode: "first" }).config;
    expect(
      monthlyPolicyGrant(config, person(), "2026-01", "2026-01-01").annual,
    ).toBe(4);
    expect(
      monthlyPolicyGrant(config, person(), "2026-02", "2026-02-01").annual,
    ).toBe(1);
    expect(
      total(
        calculatePolicyYear(config, person(), 2026, "2026-12-31", empty, []),
      ),
    ).toBe(15);
  });
  it("does not grant a future scheduled credit early", () => {
    const { config } = setup({ grantDay: "15" });
    expect(
      monthlyPolicyGrant(config, person(), "2026-01", "2026-01-14").annual,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(config, person(), "2026-01", "2026-01-15").annual,
    ).toBe(1);
  });
  it("AT-34/35 separates the date earned from the monthly eligibility threshold", () => {
    const { config } = setup({ minimumWorkedDays: 1, grantWorkedDays: 2, grantDay: "actual_worked" });
    const staff = person({ attendance: [
      { date: "2026-01-02", worked: 0, units: 0, paidLeave: 1 },
      { date: "2026-01-03", worked: 480, units: 1, paidLeave: 0 },
      { date: "2026-01-04", worked: 240, units: 0.5, paidLeave: 0.5 },
      { date: "2026-01-05", worked: 240, units: 0.5, paidLeave: 0.5 },
    ] });
    const roundTrip = parseLeavePolicyConfiguration(config);
    expect(monthlyPolicyGrant(roundTrip, staff, "2026-01", "2026-01-04").annual).toBe(0);
    expect(monthlyPolicyGrant(roundTrip, staff, "2026-01", "2026-01-05")).toMatchObject({ date:"2026-01-05", annual:1 });
    roundTrip.policies[0].minimumWorkedDays = 3;
    expect(monthlyPolicyGrant(roundTrip, staff, "2026-01", "2026-01-05").annual).toBe(0);
  });

  it("loads previous configurations without a grant threshold and rejects impossible days", () => {
    const { config } = setup({ grantDay:"worked", minimumWorkedDays:7 });
    const legacy = JSON.parse(JSON.stringify(config));
    delete legacy.policies[0].grantWorkedDays;
    expect(parseLeavePolicyConfiguration(legacy).policies[0]).toMatchObject({ grantWorkedDays:7, grantDay:"actual_worked" });
    config.policies[0].grantWorkedDays = 32;
    expect(() => parseLeavePolicyConfiguration(config)).toThrow("Số ngày đi làm");
  });

  it("AT-34 freezes earlier grants and replays manual usage once across the monthly boundary", () => {
    const { config } = setup({ monthlyMode: "divide", annualDays: 12 });
    const staff = person();
    const usage = [{date:"2026-01-28",category:"used" as const,amount:0.5}];
    const old = calculatePolicyYear(config, staff, 2026, "2026-03-31", empty, usage);
    config.policies[0].annualDays = 24;
    const fromMarch = (previous: typeof old.entries) => calculatePolicyYear(config,staff,2026,"2026-03-31",
      empty,usage,{from:"2026-03-01",previous});
    const updated = fromMarch(old.entries);
    expect(updated.entries["grant:2026-01:annual"]).toEqual(old.entries["grant:2026-01:annual"]);
    expect(updated.entries["grant:2026-02:annual"].amount).toBe(1);
    expect(updated.entries["grant:2026-03:annual"].amount).toBe(2);
    expect(updated.closing.annual).toBe(3.5);
    expect(fromMarch(updated.entries)).toEqual(updated);
  });

  it("uses real attendance and approved unpaid days for eligibility", () => {
    const { config } = setup({
      minimumWorkedDays: 2,
      maxUnpaidDays: 1,
      grantDay: "actual_worked",
    });
    const staff = person({
      attendance: [
        { date: "2026-01-05", worked: 480, units: 1, paidLeave: 0 },
        { date: "2026-01-06", worked: 480, units: 1, paidLeave: 0 },
      ],
    });
    expect(
      monthlyPolicyGrant(config, staff, "2026-01", "2026-01-05").annual,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(config, staff, "2026-01", "2026-01-06"),
    ).toMatchObject({ date: "2026-01-06", annual: 1 });
    staff.leaves = [
      {
        date: "2026-01-01",
        units: 2,
        code: "unpaid",
        paid: false,
        deductsBalance: false,
        from: "2026-01-01",
        to: "2026-01-02",
        maternity: false,
      },
    ];
    expect(
      monthlyPolicyGrant(config, staff, "2026-01", "2026-01-31").annual,
    ).toBe(0);
  });
  it("excludes maternity months while respecting entry and return cutoffs", () => {
    const { config } = setup({
      maternityExcluded: true,
      maternityLeaveCutoff: 15,
      maternityReturnCutoff: 15,
    });
    const staff = person({
      leaves: [
        {
          date: "2026-02-20",
          units: 1,
          code: "maternity",
          paid: true,
          deductsBalance: false,
          from: "2026-02-20",
          to: "2026-05-10",
          maternity: true,
        },
      ],
    });
    expect(
      monthlyPolicyGrant(config, staff, "2026-02", "2026-02-28").annual,
    ).toBe(1);
    expect(
      monthlyPolicyGrant(config, staff, "2026-03", "2026-03-31").annual,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(config, staff, "2026-05", "2026-05-31").annual,
    ).toBe(1);
  });
  it("applies termination cutoff without crediting months after employment ends", () => {
    const { config } = setup({ terminationCutoff: 15 });
    const staff = person({ end: "2026-03-14" });
    expect(
      monthlyPolicyGrant(config, staff, "2026-03", "2026-03-31").annual,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(config, staff, "2026-04", "2026-04-30").annual,
    ).toBe(0);
  });
});
describe("AT-35 cycle transitions and ledger conservation", () => {
  it("caps carryover including older live carry and expires it only after the deadline", () => {
    const { config } = setup({
      carryCapEnabled: true,
      carryCap: 3,
      carryExpiry: "month:3",
    });
    const opening = {
      annual: 5,
      seniority: 1,
      carryover: 1,
      carryExpiry: "2026-03-31",
    };
    const movement: PolicyMovement[] = [
      { date: "2026-02-02", category: "used", amount: 2 },
    ];
    const march = calculatePolicyYear(
        config,
        person(),
        2026,
        "2026-03-31",
        opening,
        movement,
      ),
      april = calculatePolicyYear(
        config,
        person(),
        2026,
        "2026-04-01",
        opening,
        movement,
      );
    expect(march.closing.carryover).toBe(1);
    expect(april.closing.carryover).toBe(0);
    expect(total(april)).toBe(4);
  });
  it("rolls a July cycle in July, bridges annual leave across January, and does not double-count transfers", () => {
    const { config } = setup({
      cycleMonth: 7,
      cycleEndMonth: 6,
      cycleEndYear: "next",
      carryCapEnabled: true,
      carryCap: 5,
      carryExpiry: "cycle:1",
    });
    const movement: PolicyMovement[] = [
        { date: "2026-05-05", category: "used", amount: 3 },
      ],
      opening = { ...empty, annual: 6 };
    const r = calculatePolicyYear(
      config,
      person({ start: "2025-07-01" }),
      2026,
      "2026-08-01",
      opening,
      movement,
    );
    expect(total(r)).toBe(2);
    const credits = Object.values(r.entries).reduce(
      (s, e) => s + (e.field === "expired" ? -e.amount : e.amount),
      0,
    );
    expect(Math.round((credits - 3) * 100) / 100).toBe(total(r));
    expect(carryExpiry(config.policies[0], "2026-07-01")).toBe("2026-07-31");
    expect(
      carryExpiry(
        { ...config.policies[0], carryExpiry: "month:3" },
        "2026-07-01",
      ),
    ).toBe("2027-03-31");
    const jan = calculatePolicyYear(
      config,
      person({ start: "2025-07-01" }),
      2027,
      "2027-01-01",
      { ...empty, annual: 6 },
      [],
    );
    expect(total(jan)).toBe(7);
  });
  it("carries negative days only when enabled", () => {
    let { config } = setup({ carryNegative: true });
    expect(
      total(
        calculatePolicyYear(
          config,
          person(),
          2026,
          "2026-01-01",
          { ...empty, annual: -2 },
          [],
        ),
      ),
    ).toBe(-1);
    config = setup({ carryNegative: false }).config;
    expect(
      total(
        calculatePolicyYear(
          config,
          person(),
          2026,
          "2026-01-01",
          { ...empty, annual: -2 },
          [],
        ),
      ),
    ).toBe(1);
  });
  it("applies manual grant, usage and refunds without changing the generated grant targets", () => {
    const { config } = setup();
    const original = calculatePolicyYear(
      config,
      person(),
      2026,
      "2026-03-01",
      empty,
      [],
    );
    const r = calculatePolicyYear(config, person(), 2026, "2026-03-01", empty, [
      { date: "2026-01-03", category: "annual", amount: 2 },
      { date: "2026-02-03", category: "used", amount: 1 },
      { date: "2026-02-04", category: "used", amount: -1 },
    ]);
    expect(r.entries).toEqual(original.entries);
    expect(total(r)).toBe(5);
  });
  it("deducts selected approved reasons per monthly cycle and reverses when the leave disappears", () => {
    const { config } = setup({
      deductionEnabled: true,
      deductionEveryDays: 2,
      deductionDays: 0.5,
      deductionReasons: ["unpaid"],
    });
    const leave = {
      date: "2026-01-10",
      units: 4,
      code: "unpaid",
      paid: false,
      deductsBalance: false,
      from: "2026-01-10",
      to: "2026-01-13",
      maternity: false,
    };
    const r = calculatePolicyYear(
      config,
      person({ leaves: [leave] }),
      2026,
      "2026-01-31",
      empty,
      [],
    );
    expect(total(r)).toBe(0);
    expect(
      Object.values(r.entries).filter((e) => e.category === "deduction"),
    ).toHaveLength(1);
    expect(
      total(
        calculatePolicyYear(config, person(), 2026, "2026-01-31", empty, []),
      ),
    ).toBe(1);
  });
  it("uses a shifted monthly start and carries a December credit into the correct calendar year", () => {
    const { config } = setup({ grantDay: "end", from: "2025-01" }, 15);
    expect(
      monthlyPolicyGrant(
        config,
        person({ start: "2025-01-01" }),
        "2026-01",
        "2026-02-13",
      ).annual,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(
        config,
        person({ start: "2025-01-01" }),
        "2026-01",
        "2026-02-14",
      ),
    ).toMatchObject({ date: "2026-02-14", annual: 1 });
    const r = calculatePolicyYear(
      config,
      person({ start: "2025-01-01" }),
      2026,
      "2026-01-14",
      empty,
      [],
    );
    expect(
      Object.values(r.entries).some(
        (e) => e.date === "2026-01-14" && e.amount === 1,
      ),
    ).toBe(true);
  });
});
describe("AT-35 seniority, bonus and advances", () => {
  it("matches Trial 13165 across the January anniversary and July reset without 20 worked days", () => {
    const {config}=setup({ from: "2023-12", monthlyMode:"first", minimumWorkedDays:20,
      cycleMonth:7,cycleEndMonth:6,cycleEndYear:"next",carryExpiry:"cycle:1",seniorityEnabled:true,
      senioritySteps:[{years:5,days:1},{years:8,days:2}] });
    const staff=person({start:"2020-01-01"});
    const jan=calculatePolicyYear(config,staff,2025,"2025-01-31",empty,[]);
    expect(jan.closing.seniority).toBe(1);
    const r=calculatePolicyYear(config,staff,2026,"2026-12-15",{...empty,seniority:1},[]);
    expect(r.closing).toMatchObject({annual:0,seniority:1,carryover:0});
    expect(r.entries["cycle:2026-07:expiredSeniority"]).toMatchObject({amount:1});
    expect(r.entries["grant:2026-07:seniority"]).toMatchObject({amount:1});
    expect(r.entries["grant:2026-01:seniority"]).toBeUndefined();
  });
  it("uses the configured leave period for long unpaid leave across calendar months", () => {
    const {config}=setup({longUnpaidExcluded:true,longUnpaidLeaveCutoff:10,longUnpaidReturnCutoff:10},26);
    const grant=(from:string,to:string)=>monthlyPolicyGrant(config,person({leaves:[
      {from,to,date:from,units:1,paid:false,deductsBalance:false,maternity:false,code:"KL"}
    ]}),"2026-02","2026-03-25").annual;
    expect(grant("2026-01-01","2026-02-25")).toBe(1);
    expect(grant("2026-01-01","2026-03-08")).toBe(1);
    expect(grant("2026-01-01","2026-03-09")).toBe(0);
    expect(grant("2026-03-10","2026-04-15")).toBe(0);
    expect(grant("2026-03-11","2026-04-15")).toBe(1);
  });
  it("uses the actual return day after inclusive long unpaid leave",()=>{
    const {config}=setup({longUnpaidExcluded:true,longUnpaidLeaveCutoff:15,longUnpaidReturnCutoff:15});
    const grant=(to:string)=>monthlyPolicyGrant(config,person({leaves:[{from:"2026-02-01",to,date:"2026-02-01",units:1,paid:false,deductsBalance:false,maternity:false,code:"KL"}]}),"2026-03","2026-03-31");
    expect(grant("2026-03-13").annual).toBe(1);
    expect(grant("2026-03-14").annual).toBe(0);
  });
  it("uses complete years, relative milestones, and conserves a yearly fractional seniority award", () => {
    const { p, config } = setup({
      seniorityEnabled: true,
      senioritySteps: [
        { years: 5, days: 1 },
        { years: 8, days: 2 },
      ],
    });
    const staff = person({ start: "2013-02-01" });
    expect(policySeniority(staff, p, "2026-01-31")).toBe(1);
    expect(policySeniority(staff, p, "2026-02-01")).toBe(3);
    const single = setup({ seniorityEnabled: true });
    const r = calculatePolicyYear(
      single.config,
      person({ start: "2001-01-01" }),
      2026,
      "2026-12-31",
      empty,
      [],
    );
    expect(
      Object.values(r.entries)
        .filter((e) => e.category === "seniority")
        .reduce((s, e) => s + e.amount, 0),
    ).toBeCloseTo(5, 2);
    void config;
  });
  it("distinguishes restarting, continuing and excluding employment gaps", () => {
    const staff = person({
      start: "2025-01-01",
      employment: [
        { date: "2010-01-01", kind: "hire" },
        { date: "2015-01-01", kind: "termination" },
        { date: "2025-01-01", kind: "hire" },
      ],
    });
    const { p } = setup({ seniorityEnabled: true });
    expect(policySeniority(staff, p, "2026-01-01")).toBe(0);
    expect(
      policySeniority(staff, { ...p, rehireMode: "continue" }, "2026-01-01"),
    ).toBe(3);
    expect(
      policySeniority(staff, { ...p, rehireMode: "exclude_gap" }, "2026-01-01"),
    ).toBe(1);
  });
  it("awards the configured continuity bonus at the configured interval", () => {
    const { config } = setup({
      bonusEnabled: true,
      bonusEveryMonths: 2,
      bonusDays: 1,
    });
    expect(
      monthlyPolicyGrant(config, person(), "2026-01", "2026-01-31").bonus,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(config, person(), "2026-02", "2026-02-28").bonus,
    ).toBe(1);
  });
  it("counts months with granted leave, independently of attendance rows or unpaid days below the threshold", () => {
    const { config } = setup({
      bonusEnabled: true,
      bonusContinuity: "attendance",
      bonusEveryMonths: 2,
      bonusDays: 1,
      maxUnpaidDays: 2,
    });
    const staff = person({
      attendance: [],
      leaves: [{
        date: "2026-01-10", from: "2026-01-10", to: "2026-01-10",
        code: "UNPAID", paid: false, units: 1, deductsBalance: false, maternity: false,
      }],
    });
    expect(monthlyPolicyGrant(config, staff, "2026-02", "2026-02-28").bonus).toBe(1);
    staff.leaves[0].units = 3;
    expect(monthlyPolicyGrant(config, staff, "2026-02", "2026-02-28").bonus).toBe(0);
    expect(monthlyPolicyGrant(config, staff, "2026-03", "2026-03-31").bonus).toBe(1);
  });
  it("limits advances by contract tenure, remaining cycle periods and termination", () => {
    const { config } = setup({ advanceEnabled: true, advanceMode: "quarter" });
    expect(policyAdvance(config, person(), "2026-01-10")).toBe(0);
    expect(policyAdvance(config, person(), "2026-02-01")).toBe(1);
    expect(
      policyAdvance(config, person({ hasTermination: true }), "2026-02-01"),
    ).toBe(1);
    config.policies[0].blockAdvanceOnTermination = true;
    expect(
      policyAdvance(config, person({ hasTermination: true }), "2026-02-01"),
    ).toBe(0);
    config.policies[0].advanceMode = "custom";
    config.policies[0].advanceDays = 2.5;
    expect(policyAdvance(config, person(), "2026-02-01")).toBe(2.5);
  });
  it("uses the requested future month for future-month advances, including a delayed current credit", () => {
    const { config } = setup({
      advanceEnabled: true,
      advanceMode: "future",
      grantDay: "15",
      advanceMinimumMonths: 0,
    });
    expect(policyAdvance(config, person(), "2026-01-06", "2026-03-20")).toBe(3);
    expect(policyAdvance(config, person(), "2026-01-06", "2026-01-20")).toBe(1);
  });
});
describe("AT-35 validation and management scope", () => {
  it("rejects unknown fields, malformed periods, invalid cycles and disabled-selector leftovers", () => {
    const { config } = setup();
    expect(parseLeavePolicyConfiguration(config)).toEqual(config);
    for (const input of [
      { ...config, unexpected: true },
      { ...config, monthlyStartDay: 32 },
      { ...config, policies: [{ ...config.policies[0], from: "2026-13" }] },
      { ...config, policies: [{ ...config.policies[0], cycleMonth: 7 }] },
      {
        ...config,
        policies: [
          {
            ...config.policies[0],
            deductionEnabled: true,
            deductionReasons: [],
          },
        ],
      },
    ])
      expect(() => parseLeavePolicyConfiguration(input)).toThrow();
  });
  it("denies changing company-wide settings with only department scope before accessing data", async () => {
    const prisma = { leavePolicySettings: { findUnique: jest.fn() } };
    const service = new LeavePolicySettingsService(
      prisma as never,
      {} as never,
      {
        resolve: async () => ({
          level: "department",
          departmentIds: ["team"],
          employeeIds: [],
        }),
      } as never,
    );
    await expect(service.get({} as never)).rejects.toThrow("phạm vi công ty");
    expect(prisma.leavePolicySettings.findUnique).not.toHaveBeenCalled();
  });
});

describe("AT-35 short calendar months", () => {
  it("keeps numeric grant days inside a shifted cycle and clamps recurring leap-day deadlines", () => {
    const { config, p } = setup(
      { from: "2025-01", grantDay: "1", carryExpiry: "cycle:1" },
      31,
    );
    expect(
      monthlyPolicyGrant(
        config,
        person({ start: "2025-01-01" }),
        "2026-01",
        "2026-01-31",
      ).annual,
    ).toBe(0);
    expect(
      monthlyPolicyGrant(
        config,
        person({ start: "2025-01-01" }),
        "2026-01",
        "2026-02-01",
      ),
    ).toMatchObject({ date: "2026-02-01", annual: 1 });
    expect(carryExpiry(p, "2026-01-31")).toBe("2026-02-27");
    expect(carryExpiry(p, "2026-02-28", 31)).toBe("2026-03-30");
    expect(
      carryExpiry(
        { ...p, carryExpiry: "custom", carryExpiryDate: "02-29" },
        "2026-01-01",
      ),
    ).toBe("2026-02-28");
  });
});

describe("AT-34/35 mixed working days and effective policies", () => {
  it("earns one day after ten 0.10 shifts even when a paid day off is interleaved", () => {
    const { config } = setup({ grantDay: "actual_worked", grantWorkedDays: 1, minimumWorkedDays: 1 });
    const attendance = Array.from({ length: 11 }, (_, i) => ({
      date: "2026-01-" + String(i + 1).padStart(2, "0"),
      worked: i === 4 ? 0 : 48, units: i === 4 ? 0 : 0.1, paidLeave: i === 4 ? 1 : 0
    }));
    const staff = person({ attendance });
    expect(monthlyPolicyGrant(config, staff, "2026-01", "2026-01-10").annual).toBe(0);
    expect(monthlyPolicyGrant(config, staff, "2026-01", "2026-01-11")).toMatchObject({
      date: "2026-01-11", annual: 1
    });
  });

  it("does not count a double shift twice or use time off to reach the worked threshold", () => {
    const { config } = setup({ grantDay: "actual_worked", grantWorkedDays: 2 });
    const staff = person({ attendance: [
      { date: "2026-01-03", worked: 600, units: 2, paidLeave: 0 },
      { date: "2026-01-04", worked: 120, units: 0.25, paidLeave: 0.75 },
      { date: "2026-01-05", worked: 360, units: 0.75, paidLeave: 0 }
    ] });
    expect(monthlyPolicyGrant(config, staff, "2026-01", "2026-01-04").annual).toBe(0);
    expect(monthlyPolicyGrant(config, staff, "2026-01", "2026-01-05").date).toBe("2026-01-05");
  });

  it("uses the first matching scope and applies the new contract on the start date only", () => {
    const { config, p } = setup({ employees: ["qa"], contractTypes: ["ct"], grantOnContractStart: true });
    config.policies.push({ ...p, id: "department", employees: [], departments: ["team"], annualDays: 24 });
    const staff = person({ contracts: [
      { type: "probation", typeId: "trial", start: "2026-01-01", end: "2026-02-14", probation: true },
      { type: "official", typeId: "ct", start: "2026-02-15", end: null, probation: false }
    ] });
    expect(monthlyPolicyGrant(config, staff, "2026-02", "2026-02-14").annual).toBe(0);
    expect(monthlyPolicyGrant(config, staff, "2026-02", "2026-02-15")).toMatchObject({
      date: "2026-02-15", annual: 2
    });
    expect(monthlyPolicyGrant(config, staff, "2026-03", "2026-03-31").annual).toBe(1);
  });

  it.each([["2026-03-02", 1], ["2026-03-03", 0]] as const)(
    "checks the full unpaid period ending %s in the winning policy across a short February", (to, annual) => {
      const { config, p } = setup({ longUnpaidExcluded: true, positions: ["dev"] }, 26);
      config.policies.push({ ...p, id: "fallback", positions: [], longUnpaidExcluded: false });
      const staff = person({ leaves: [{ date: "2026-03-01", units: 1, code: "UP",
        paid: false, deductsBalance: false, from: "2026-02-02", to, maternity: false }] });
      expect(monthlyPolicyGrant(config, staff, "2026-02", "2026-03-25").annual).toBe(annual);
      expect(monthlyPolicyGrant(config, staff, "2026-03", "2026-04-25").annual).toBe(1);
    });
});

it("AT-35 retains eligibility at exactly the unpaid limit and blocks the next fraction", () => {
  const { config } = setup({ maxUnpaidDays: 0.3 });
  const absence = (date: string, units: number) => ({
    date, units, paid: false, deductsBalance: false, maternity: false, code: "UP", from: date, to: date,
  });
  const leaves = [absence("2026-01-02", 0.1), absence("2026-01-03", 0.2), absence("2026-01-04", 0.005)];
  expect(monthlyPolicyGrant(config, person({ leaves }), "2026-01", "2026-01-03").annual).toBe(1);
  expect(monthlyPolicyGrant(config, person({ leaves }), "2026-01", "2026-01-04").annual).toBe(0);
});

describe("AT-34/35 employment history in leave balances", () => {
  async function load(events: [string, string, string?][], departures: string[] = []) {
    const findUnique = jest.fn().mockResolvedValue({
      id: "qa", startDate: new Date("2026-01-01"), workHistory: [],
      terminations: departures.map(day => ({ lastWorkingDate: new Date(day) })),
      contracts: [{ type: "official", startDate: new Date("2026-01-01") }],
      employmentEvents: events.map(([status, from, to]) => ({
        status, startsOn: new Date(from), endsOn: to ? new Date(to) : null,
      })),
    });
    const empty = { findMany: async () => [] };
    const service = new LeavePolicySettingsService({
      employee: { findUnique }, request: empty, attendanceDay: empty, department: empty,
    } as never, {} as never, {} as never);
    const staff = await service.person("qa", 2026);
    expect(findUnique.mock.calls[0][0].select.employmentEvents.where).toEqual({ cancelledAt: null });
    return staff;
  }

  it("blocks an advance for a planned departure only when the policy requires it", async () => {
    const staff = await load([["STOP_WORKING", "2099-03-01"]]);
    const { config, p } = setup({ advanceEnabled: true, advanceMode: "custom", advanceDays: 2 });
    expect(policyAdvance(config, staff, "2026-04-01")).toBe(2);
    p.blockAdvanceOnTermination = true;
    expect(policyAdvance(config, staff, "2026-04-01")).toBe(0);
  });

  it.each([["2026-01-29", 1], ["2026-01-30", 0]] as const)(
    "uses inclusive HR leave through %s without creating another request",
    async (end, expected) => {
      const staff = await load([["LEAVE_UNPAID", "2026-01-01", end]]);
      const { config } = setup({ longUnpaidExcluded: true });
      expect(staff.leaves).toEqual([]);
      expect(monthlyPolicyGrant(config, staff, "2026-01", "2026-01-31").annual).toBe(expected);
      expect(monthlyPolicyGrant(config, staff, "2026-02", "2026-02-28").annual).toBe(1);
    },
  );

  it("does not keep blocking a returning employee for an old departure", async () => {
    const staff = await load([["STOP_WORKING", "2026-01-02"], ["WORKING", "2026-01-03"]], ["2026-01-02"]);
    expect(staff.hasTermination).toBe(false);
  });

  it("respects early return and does not mistake temporary leave for resignation", async () => {
    const staff = await load([["LEAVING", "2026-01-01", "2026-04-30"], ["WORKING", "2026-02-04"]]);
    const { config } = setup({ maternityExcluded: true, maternityReturnCutoff: 5 });
    expect(staff.hasTermination).toBe(false);
    expect(monthlyPolicyGrant(config, staff, "2026-01", "2026-01-31").annual).toBe(0);
    expect(monthlyPolicyGrant(config, staff, "2026-02", "2026-02-28").annual).toBe(1);
    expect(monthlyPolicyGrant(config, staff, "2026-03", "2026-03-31").annual).toBe(1);
  });
});

it("AT-35 separates disjoint ranges and retains the inclusive calendar dates of a single request", async () => {
  const employee = { id:"qa", startDate:new Date("2026-01-01"), workHistory:[], employmentEvents:[],
    terminations:[], contracts:[{ type:"official", startDate:new Date("2026-01-01") }] };
  const first = "2026-01-02", last = "2026-02-02";
  const days = [first, last].map(date => ({ date, units:1 }));
  const ranges = days.map(({date}) => ({fromDate:date, toDate:date}));
  const database = {
    employee:{findUnique:async()=>employee},
    request:{findMany:async()=>[{fromDate:new Date(first), toDate:new Date(last), payload:{days, ranges, paid:false}}]},
    department:{findMany:async()=>[]}, attendanceDay:{findMany:async()=>[]},
  };
  const service = new LeavePolicySettingsService(database as never, {} as never, {} as never);
  const {config} = setup({longUnpaidExcluded:true});
  const jan = async () => monthlyPolicyGrant(config, await service.person("qa", 2026), "2026-01", "2026-01-31").annual;
  expect(await jan()).toBe(1);
  ranges.splice(0, 2, {fromDate:first, toDate:last});
  expect(await jan()).toBe(0);
  ranges.splice(0, 1, {fromDate:"2026-01-18", toDate:last}, {fromDate:first, toDate:"2026-01-17"});
  expect(await jan()).toBe(0);
  ranges.length = 0;
  expect(await jan()).toBe(0);
});

it("AT-35 defers an immediate contract-start grant when a minimum term is configured", () => {
  const { config } = setup({
    contractTypes: ["ct"],
    startSource: "first_contract",
    grantOnContractStart: true,
    minimumContractMonths: 2,
    grantDay: "7",
    accrueFrom: "probation",
  });
  const staff = person({
    start: "2026-01-10",
    contracts: [{ ...person().contracts[0], start: "2026-01-10" }],
  });
  for (const date of ["2026-01-10", "2026-02-28", "2026-03-09"]) {
    expect(monthlyPolicyGrant(config, staff, date.slice(0, 7), date).annual).toBe(0);
  }
  expect(monthlyPolicyGrant(config, staff, "2026-03", "2026-03-10")).toMatchObject({
    date: "2026-03-10", annual: 3,
  });
  expect(monthlyPolicyGrant(config, staff, "2026-04", "2026-04-07")).toMatchObject({
    date: "2026-04-07", annual: 1,
  });
});

it("AT-34/35 applies one policy to mixed shifts and advances across a mid-month contract change", () => {
  const { config, p } = setup({
    employees: ["qa"], contractTypes: ["ct"], grantDay: "actual_worked", grantWorkedDays: 1,
    minimumWorkedDays: 1, grantOnContractStart: false, joinCutoff: null,
    advanceEnabled: true, advanceMode: "custom", advanceDays: 1.5,
    advanceContracts: ["ct"], advanceMinimumMonths: 0,
  });
  config.policies.push({ ...p, id: "team", employees: [], departments: ["team"], advanceDays: 3 });
  const staff = person({
    contracts: [
      { type: "probation", typeId: "trial", start: "2026-01-01", end: "2026-01-14", probation: true },
      { type: "official", typeId: "ct", start: "2026-01-15", end: null, probation: false },
    ],
    attendance: [
      { date: "2026-01-15", worked: 120, units: 0.25, paidLeave: 0.75 },
      { date: "2026-01-16", worked: 360, units: 0.75, paidLeave: 0 },
    ],
  });
  expect(policyAdvance(config, staff, "2026-01-14")).toBe(0);
  expect(policyAdvance(config, staff, "2026-01-15")).toBe(1.5);
  expect(monthlyPolicyGrant(config, staff, "2026-01", "2026-01-15").annual).toBe(0);
  expect(monthlyPolicyGrant(config, staff, "2026-01", "2026-01-16")).toMatchObject({
    date: "2026-01-16", annual: 1,
  });
  expect(policyAdvance(config, { ...staff, id: "peer" }, "2026-01-15")).toBe(3);
});

it("AT-34/35 Trial 13156 keeps the original policy during overlapping shifts and a later scoped rule", () => {
  const { config, p } = setup({
    from: "2023-12", monthlyMode: "first", minimumWorkedDays: 20,
    cycleMonth: 7, cycleEndMonth: 6, cycleEndYear: "next",
  });
  const scoped = {
    ...defaultLeavePolicy("qa-department-position", "2026-12"),
    to: "2027-01", departments: ["team"], positions: ["dev"],
    advanceEnabled: true, advanceMode: "custom" as const, advanceDays: 2,
    advanceMinimumMonths: 1, advanceContracts: ["ct"],
    longUnpaidExcluded: true, longUnpaidLeaveCutoff: 15, longUnpaidReturnCutoff: 15,
  };
  config.policies.push(scoped);
  const contract = { ...person().contracts[0], start: "2026-10-01" };
  const staff = person({
    start: "2025-01-01", official: "2026-10-01",
    contracts: [contract, { ...contract, start: "2026-12-04", end: "2026-12-06" }],
    attendance: [{ date: "2026-12-10", worked: 600, units: 2, paidLeave: 0 }],
  });
  expect(policyFor(config, staff, "2026-12")).toBe(p);
  expect(policyAdvance(config, staff, "2026-12-23")).toBe(0);
  expect(policyAdvance({ ...config, policies: [scoped] }, staff, "2026-12-23")).toBe(2);
  const grant = () => monthlyPolicyGrant(config, staff, "2026-12", "2026-12-31").annual;
  expect(grant()).toBe(0);
  // Boundary checks beyond the single double-shift day observed in Trial.
  for (let day = 11; day <= 28; day++) {
    staff.attendance.push({ date: `2026-12-${day}`, worked: 480, units: 1, paidLeave: 0 });
  }
  expect(grant()).toBe(0);
  staff.attendance.push({ date: "2026-12-29", worked: 480, units: 1, paidLeave: 0 });
  expect(grant()).toBe(1);
});
