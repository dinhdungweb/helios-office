import { BadRequestException } from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsArray,
  ArrayUnique,
  ArrayMaxSize,
  ArrayMinSize,
  IsString,
  IsIn,
  IsBoolean,
  IsNumber,
  Min,
  Max,
  IsInt,
  ValidateNested,
  MaxLength,
} from "class-validator";
import { addDays } from "../attendance/engine/zoned-time";
import type { Prisma } from "@prisma/client";

export const expiryOptions = [
  "never",
  "month",
  "year",
  ...[1, 2, 3, 6, 12].map((n) => "after-" + n),
  ...Array.from({ length: 12 }, (_, i) => "next-" + (i + 1)),
];
export const closeLevels = ["all", "company", "branch", "department"];
export class CompensationRule {
  @IsArray() @ArrayUnique() @ArrayMaxSize(500) @IsString({ each: true }) departmentIds!: string[];
  @IsArray() @ArrayUnique() @ArrayMaxSize(500) @IsString({ each: true }) positionIds!: string[];
  @IsArray() @ArrayUnique() @ArrayMaxSize(500) @IsString({ each: true }) jobTitleIds!: string[];
  @IsArray() @ArrayUnique() @ArrayMaxSize(500) @IsString({ each: true }) levelIds!: string[];
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0.0001) @Max(100) ratio!: number;
  @IsIn(expiryOptions) expiry!: string;
  @IsBoolean() advance!: boolean;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9999) maxHours!: number;
}
export class CompensationSettingsDto {
  @IsBoolean() enabled!: boolean;
  @IsString() @MaxLength(150) leaveTypeId!: string;
  @IsInt() @Min(1) @Max(1440) minutesPerDay!: number;
  @IsIn(closeLevels) minimum!: string;
  @IsBoolean() automatic!: boolean;
  @IsInt() @Min(0) @Max(31) delay!: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CompensationRule)
  rules!: CompensationRule[];
}
export const personSelect = {
  id: true,
  departmentId: true,
  positionId: true,
  jobTitleId: true,
  jobTitle: { select: { levelId: true } },
} as const;
type Person = Prisma.EmployeeGetPayload<{ select: typeof personSelect }>;
export type Plan = Pick<CompensationSettingsDto, "minimum" | "automatic" | "delay" | "rules">;
export function canCloseCompensation(level: string | undefined, minimum = "all") {
  // A Helios tenant represents a single company.
  const rank =
    level === "company" ? 0 : level === "branch" ? 2 : level === "department" || level === "department_tree" ? 3 : 99;
  return rank <= closeLevels.indexOf(minimum);
}
export function matchedRule(rules: CompensationRule[] | undefined, person: Person) {
  let result: CompensationRule | undefined,
    score = -1;
  for (const r of rules ?? []) {
    const pairs: [string[], string | null | undefined][] = [
      [r.departmentIds, person.departmentId],
      [r.positionIds, person.positionId],
      [r.jobTitleIds, person.jobTitleId],
      [r.levelIds, person.jobTitle?.levelId],
    ];
    const weight = pairs.filter(([ids]) => ids.length).length;
    if (weight > score && pairs.every(([ids, id]) => !ids.length || (!!id && ids.includes(id)))) {
      score = weight;
      result = r;
    }
  }
  return result;
}
export async function rulesFor(db: Pick<Prisma.TransactionClient, "employee">, ids: string[], plan?: Plan) {
  const result = new Map<string, CompensationRule>();
  if (!plan?.rules.length || !ids.length) return result;
  const people = await db.employee.findMany({ where: { id: { in: ids } }, select: personSelect });
  for (const p of people) {
    const r = matchedRule(plan.rules, p);
    if (r) result.set(p.id, r);
  }
  return result;
}
export function expiration(date: string, option: string) {
  const y = +date.slice(0, 4),
    m = +date.slice(5, 7),
    d = +date.slice(8, 10);
  const end = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  if (option === "never") return null;
  if (option === "year") return y + "-12-31";
  if (option === "month") return end(y, m);
  const n = Number(option.split("-")[1]);
  if (option.startsWith("next-")) return end(y + 1, n);
  const last = end(y, m + n);
  return last.slice(0, 8) + String(Math.min(d, Number(last.slice(8)))).padStart(2, "0");
}
type Movement = { date: string; field: string; minutes: number; expiry?: string };
export function applyExpiry(rows: Movement[], rule: CompensationRule | undefined, from: string, to: string) {
  // Consume the earliest expiring credit first. An advance is repaid before creating a new lot.
  const result: Movement[] = [];
  let debt = 0;
  const lots: { due: string; minutes: number }[] = [];
  function expire(day: string) {
    while (lots.length && lots[0].due <= day) {
      const lot = lots.shift()!;
      if (lot.minutes > 0.000001) result.push({ date: lot.due, minutes: lot.minutes, field: "expired" });
    }
  }
  function debit(value: number) {
    while (value > 0 && lots.length) {
      const lot = lots[0],
        used = Math.min(value, lot.minutes);
      value -= used;
      lot.minutes -= used;
      if (lot.minutes < 0.000001) lots.shift();
    }
    debt += value;
  }
  const order = (r: Movement) => (r.field === "carriedOver" ? 0 : r.field === "opening" ? 1 : 2);
  const ordered = rows
    .filter((r) => r.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || order(a) - order(b));
  for (const row of ordered) {
    expire(row.date);
    if (row.field === "carriedOver" && result.some((r) => r.date.slice(0, 4) < row.date.slice(0, 4))) continue;
    const value = row.field === "expired" || row.field === "used" ? -row.minutes : row.minutes;
    if (value < 0) debit(-value);
    else {
      const repay = Math.min(value, debt);
      debt -= repay;
      const last = expiration(row.date, row.expiry ?? rule?.expiry ?? "never");
      if (value > repay) lots.push({ due: last ? addDays(last, 1) : "9999-12-31", minutes: value - repay });
      lots.sort((a, b) => a.due.localeCompare(b.due));
    }
    result.push(row);
  }
  expire(to);
  const jan = from.slice(0, 4) + "-01-01";
  const prior = result
    .filter((r) => r.date < jan)
    .reduce((sum, r) => sum + (r.field === "expired" || r.field === "used" ? -r.minutes : r.minutes), 0);
  const inRange = result.filter((r) => r.date >= jan);
  if (Math.abs(prior) > 0.000001) inRange.unshift({ date: jan, field: "carriedOver", minutes: prior });
  return inRange;
}
export function dueMonth(today: string, delay: number) {
  // Even a zero delay must allow the last calendar day to finish.
  const monthStart = addDays(today, -Math.max(1, delay)).slice(0, 7) + "-01";
  const boundary = addDays(today, -Math.max(1, delay));
  return addDays(boundary, 1).endsWith("-01") ? boundary.slice(0, 7) : addDays(monthStart, -1).slice(0, 7);
}
export function checkPlan(body: CompensationSettingsDto) {
  if (body.enabled && !body.leaveTypeId) throw new BadRequestException("Chọn quỹ nghỉ bù.");
  const keys = body.rules.map((r) =>
    JSON.stringify([r.departmentIds, r.positionIds, r.jobTitleIds, r.levelIds].map((ids) => [...ids].sort())),
  );
  if (new Set(keys).size !== keys.length) throw new BadRequestException("Hai cài đặt có cùng đối tượng áp dụng.");
  if (body.rules.some((r) => r.advance && !r.maxHours)) throw new BadRequestException("Nhập số giờ tối đa được ứng.");
}
