export type LeavePolicyRule = {
  id: string;
  from: string;
  to: string | null;
  departments: string[];
  positions: string[];
  titles: string[];
  levels: string[];
  employees: string[];
  contractTypes: string[];
  startSource: string;
  minimumContractMonths: number;
  accrueFrom: "probation" | "eligibility";
  annualDays: number;
  monthlyMode: "first" | "divide";
  cycleMonth: number;
  cycleEndMonth: number;
  cycleEndYear: "same" | "next";
  grantDay: string;
  grantWorkedDays: number | null;
  joinCutoff: number | null;
  previousMonths: "accumulate" | "exclude_contract_month" | "discard";
  grantOnContractStart: boolean;
  bonusEnabled: boolean;
  bonusEveryMonths: number;
  bonusDays: number;
  bonusStart: "hire" | "cycle";
  bonusContinuity: "calendar" | "attendance";
  carryExpiry: string;
  carryExpiryDate: string | null;
  carryCapEnabled: boolean;
  carryCap: number;
  carryNegative: boolean;
  terminationCutoff: number | null;
  maxUnpaidDays: number | null;
  minimumWorkedDays: number | null;
  seniorityEnabled: boolean;
  senioritySource: string;
  rehireMode: "restart" | "continue" | "exclude_gap";
  senioritySteps: { years: number; days: number }[];
  advanceEnabled: boolean;
  advanceContracts: string[];
  advanceMode: "year" | "half" | "quarter" | "future" | "custom";
  advanceDays: number;
  advanceMinimumMonths: number;
  blockAdvanceOnTermination: boolean;
  maternityExcluded: boolean;
  maternityLeaveCutoff: number | null;
  maternityReturnCutoff: number | null;
  longUnpaidExcluded: boolean;
  longUnpaidLeaveCutoff: number | null;
  longUnpaidReturnCutoff: number | null;
  deductionEnabled: boolean;
  deductionEveryDays: number;
  deductionReasons: string[];
  deductionDays: number;
};

export type LeavePolicyConfiguration = {
  monthlyStartDay: number;
  policies: LeavePolicyRule[];
};
export type LeavePolicyView = LeavePolicyConfiguration & { revision: number };
export type PolicyOption = { value: string; label: string };
export type LeavePolicyOptions = {
  departments: PolicyOption[];
  positions: PolicyOption[];
  titles: PolicyOption[];
  levels: PolicyOption[];
  employees: PolicyOption[];
  contracts: PolicyOption[];
  reasons: PolicyOption[];
};

export function defaultLeavePolicy(id: string, from: string): LeavePolicyRule {
  return {
    id,
    from,
    to: null,
    departments: [],
    positions: [],
    titles: [],
    levels: [],
    employees: [],
    contractTypes: [],
    startSource: "hire",
    minimumContractMonths: 0,
    accrueFrom: "probation",
    annualDays: 12,
    monthlyMode: "divide",
    cycleMonth: 1,
    cycleEndMonth: 12,
    cycleEndYear: "same",
    grantDay: "start",
    grantWorkedDays: null,
    joinCutoff: 15,
    previousMonths: "accumulate",
    grantOnContractStart: false,
    bonusEnabled: false,
    bonusEveryMonths: 2,
    bonusDays: 0,
    bonusStart: "hire",
    bonusContinuity: "calendar",
    carryExpiry: "month:3",
    carryExpiryDate: null,
    carryCapEnabled: false,
    carryCap: 20,
    carryNegative: false,
    terminationCutoff: null,
    maxUnpaidDays: null,
    minimumWorkedDays: null,
    seniorityEnabled: true,
    senioritySource: "hire",
    rehireMode: "restart",
    senioritySteps: [{ years: 5, days: 1 }],
    advanceEnabled: false,
    advanceContracts: [],
    advanceMode: "year",
    advanceDays: 0,
    advanceMinimumMonths: 1,
    blockAdvanceOnTermination: false,
    maternityExcluded: false,
    maternityLeaveCutoff: null,
    maternityReturnCutoff: null,
    longUnpaidExcluded: false,
    longUnpaidLeaveCutoff: null,
    longUnpaidReturnCutoff: null,
    deductionEnabled: false,
    deductionEveryDays: 1,
    deductionReasons: [],
    deductionDays: 0,
  };
}

export type PolicyContract = {
  type: string;
  typeId: string | null;
  start: string;
  end: string | null;
  probation: boolean;
};
export type PolicyLeave = {
  date: string;
  units: number;
  code: string;
  paid: boolean;
  deductsBalance: boolean;
  from: string;
  to: string;
  maternity: boolean;
};
export type PolicyPerson = {
  id: string;
  start: string;
  official: string | null;
  end: string | null;
  departmentIds: string[];
  positionId: string | null;
  titleId: string | null;
  levelId: string | null;
  contracts: PolicyContract[];
  leaves: PolicyLeave[];
  // HR timeline affects eligibility only. It never creates a leave debit.
  suspensions?: { from: string; to: string | null; maternity: boolean }[];
  attendance: {
    date: string;
    worked: number;
    units: number;
    paidLeave: number;
  }[];
  employment: { date: string; kind: string }[];
  hasTermination: boolean;
};

export type PolicyMovement = {
  field?: string;
  ledgerCategory?: string | null;
  date: string;
  category:
    | "annual"
    | "seniority"
    | "carryover"
    | "advance"
    | "used"
    | "expired";
  amount: number;
};
export type PolicyAutomaticEntry = {
  date: string;
  category: "annual" | "seniority" | "carryover" | "expired" | "deduction";
  field: "entitled" | "carriedOver" | "expired" | "adjusted" | "used";
  amount: number;
};
export type PolicyOpening = {
  annual: number;
  seniority: number;
  carryover: number;
  carryExpiry: string | null;
  carryLots?: { amount: number; expires: string | null }[];
};
