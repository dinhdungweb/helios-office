import { BadRequestException } from "@nestjs/common";
import {
  defaultLeavePolicy,
  type LeavePolicyConfiguration,
  type LeavePolicyRule,
} from "./leave-policy.types";

const month = (v: unknown): v is string =>
  typeof v === "string" && /^(20\d{2}|2100)-(0[1-9]|1[0-2])$/.test(v);
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
function fail(label: string): never {
  throw new BadRequestException(`${label} không hợp lệ.`);
}
const ids = (v: unknown) =>
  Array.isArray(v) &&
  v.length <= 1000 &&
  v.every((id) => typeof id === "string" && /^[\w.-]{1,100}$/.test(id)) &&
  new Set(v).size === v.length;
const number = (v: unknown, min: number, max: number, integer = false) =>
  typeof v === "number" &&
  Number.isFinite(v) &&
  v >= min &&
  v <= max &&
  (integer
    ? Number.isInteger(v)
    : Math.abs(v * 100 - Math.round(v * 100)) < 1e-7);
export function parseLeavePolicyConfiguration(
  input: unknown,
): LeavePolicyConfiguration {
  if (
    !object(input) ||
    Object.keys(input).some(
      (k) => !["monthlyStartDay", "policies", "revision"].includes(k),
    )
  )
    fail("Cài đặt phép");
  if (
    !number(input.monthlyStartDay, 1, 31, true) ||
    !Array.isArray(input.policies) ||
    input.policies.length > 50
  )
    fail("Ngày bắt đầu hoặc số cài đặt");
  const policies: LeavePolicyRule[] = [];
  for (const saved of input.policies as unknown[]) {
    if (!object(saved)) fail("Cài đặt");
    // Existing configurations used the eligibility field as the grant threshold.
    const worked = saved.grantDay === "worked" || saved.grantDay === "actual_worked";
    const raw: Record<string, unknown> = {
      grantWorkedDays: worked ? saved.minimumWorkedDays ?? 20 : null,
      ...saved,
      grantDay: worked ? "actual_worked" : saved.grantDay,
    };
    const defaults = defaultLeavePolicy("", "2026-01");
    if (
      Object.keys(raw).some((k) => !Object.hasOwn(defaults, k)) ||
      Object.keys(defaults).some((k) => !Object.hasOwn(raw, k))
    )
      fail("Trường cài đặt");
    if (
      typeof raw.id !== "string" ||
      !/^[\w-]{1,100}$/.test(raw.id) ||
      !month(raw.from) ||
      (raw.to !== null && (!month(raw.to) || raw.to < raw.from))
    )
      fail("Thời gian áp dụng");
    for (const key of [
      "departments",
      "positions",
      "titles",
      "levels",
      "employees",
      "contractTypes",
      "advanceContracts",
      "deductionReasons",
    ])
      if (!ids(raw[key])) fail("Đối tượng hoặc loại hợp đồng/lý do");
    for (const [key, value] of Object.entries(defaults))
      if (typeof value === "boolean" && typeof raw[key] !== "boolean")
        fail(key);
    for (const key of ["startSource", "senioritySource"])
      if (
        typeof raw[key] !== "string" ||
        !/^(hire|official|first_contract|contract:[\w.-]{1,100})$/.test(
          raw[key] as string,
        )
      )
        fail("Ngày bắt đầu tính phép");
    const enums: Record<string, string[]> = {
      accrueFrom: ["probation", "eligibility"],
      monthlyMode: ["first", "divide"],
      cycleEndYear: ["same", "next"],
      previousMonths: ["accumulate", "exclude_contract_month", "discard"],
      bonusStart: ["hire", "cycle"],
      bonusContinuity: ["calendar", "attendance"],
      rehireMode: ["restart", "continue", "exclude_gap"],
      advanceMode: ["year", "half", "quarter", "future", "custom"],
    };
    for (const [key, choices] of Object.entries(enums))
      if (!choices.includes(raw[key] as string)) fail(key);
    for (const key of [
      "annualDays",
      "bonusDays",
      "carryCap",
      "advanceDays",
      "deductionDays",
    ])
      if (!number(raw[key], 0, 365)) fail(key);
    for (const key of ["minimumContractMonths", "advanceMinimumMonths"])
      if (!number(raw[key], 0, 600, true)) fail(key);
    if (
      !number(raw.bonusEveryMonths, 1, 12, true) ||
      !number(raw.deductionEveryDays, 0.01, 366) ||
      !number(raw.cycleMonth, 1, 12, true) ||
      !number(raw.cycleEndMonth, 1, 12, true)
    )
      fail("Chu kỳ");
    if (
      raw.cycleEndMonth !== (((raw.cycleMonth as number) + 10) % 12) + 1 ||
      raw.cycleEndYear !== (raw.cycleMonth === 1 ? "same" : "next")
    )
      fail("Chu kỳ phép phải đủ 12 tháng");
    for (const key of [
      "joinCutoff",
      "terminationCutoff",
      "maternityLeaveCutoff",
      "maternityReturnCutoff",
      "longUnpaidLeaveCutoff",
      "longUnpaidReturnCutoff",
    ])
      if (raw[key] !== null && !number(raw[key], 1, 31, true)) fail(key);
    if (raw.grantWorkedDays !== null && !number(raw.grantWorkedDays, 0, 31))
      fail("Số ngày đi làm trong tháng để được tính phép");
    for (const key of ["minimumWorkedDays", "maxUnpaidDays"])
      if (raw[key] !== null && !number(raw[key], 0, 31)) fail(key);
    if (
      typeof raw.grantDay !== "string" ||
      !/^(start|end|worked|actual_worked|[1-9]|[12]\d|3[01])$/.test(
        raw.grantDay,
      )
    )
      fail("Ngày thêm phép");
    if (
      typeof raw.carryExpiry !== "string" ||
      !/^(|custom|month:([1-9]|[12]\d|3[0-6])|cycle:[1-3])$/.test(
        raw.carryExpiry,
      )
    )
      fail("Hạn lũy kế");
    if (raw.carryExpiry === "custom") {
      if (
        typeof raw.carryExpiryDate !== "string" ||
        !/^\d{2}-\d{2}$/.test(raw.carryExpiryDate) ||
        !Number.isFinite(
          new Date(`2024-${raw.carryExpiryDate}T00:00:00Z`).getTime(),
        ) ||
        (typeof raw.carryExpiryDate === "string" &&
          new Date(`2024-${raw.carryExpiryDate}T00:00:00Z`)
            .toISOString()
            .slice(5, 10) !== raw.carryExpiryDate)
      )
        fail("Ngày hết hạn lũy kế");
    } else if (raw.carryExpiryDate !== null) fail("Ngày hết hạn lũy kế");
    if (
      !Array.isArray(raw.senioritySteps) ||
      !raw.senioritySteps.length ||
      raw.senioritySteps.length > 20 ||
      raw.senioritySteps.some(
        (s) =>
          !object(s) ||
          Object.keys(s).some((k) => !["years", "days"].includes(k)) ||
          !number(s.years, 1, 50, true) ||
          !number(s.days, 0, 365),
      )
    )
      fail("Mốc thâm niên");
    if (raw.deductionEnabled && !(raw.deductionReasons as unknown[]).length)
      fail("Lý do khấu trừ phép");
    policies.push(raw as unknown as LeavePolicyRule);
  }
  if (new Set(policies.map((p) => p.id)).size !== policies.length)
    fail("Mã cài đặt trùng");
  return { monthlyStartDay: input.monthlyStartDay as number, policies };
}
