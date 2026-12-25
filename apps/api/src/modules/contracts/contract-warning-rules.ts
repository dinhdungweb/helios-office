import { BadRequestException } from "@nestjs/common";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsObject,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested
} from "class-validator";
import { displayStatus } from "./contract-rules";
import type { Prisma } from "@prisma/client";
import { companyDay } from "../approvals/engine/company-day";

const dates = ["startDate", "endDate", "signedDate", "terminatedAt", "createdAt"];
const fields = [
  ...dates,
  "employeeId",
  "jobLevelId",
  "managerId",
  "name",
  "contractTypeId",
  "departmentId",
  "positionId",
  "jobTitleId",
  "workplaceId",
  "signerId",
  "terminationReason",
  "status",
  "createdById",
  "employeeStatus",
  "appendix",
  "currencyCode",
  "exchangeRate"
];
const comparison = ["gt", "gte", "lt", "lte", "ne", "eq", "between"];
const unexpected = () => {
  throw new BadRequestException("Kiểm tra lại điều kiện lọc, giờ nhận và nội dung cảnh báo.");
};

class Condition {
  @IsOptional() @IsIn(["", "YEAR", "MONTH", "ROUND"]) fn?: string;
  @IsIn(fields) field!: string;
  @IsIn([...comparison, "in", "out", "empty", "present"]) op!: string;
  @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) @MaxLength(200, { each: true }) values!: string[];
  @IsInt() @Min(-99999) @Max(99999) offset!: number;
  @IsIn(["day", "month", "year"]) unit!: string;
}
class Conditions {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(25)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => Condition)
  all!: Condition[];
}
class Channel {
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @Matches(/^(creator|owner|manager|head|(user|group):[\w-]{1,100})$/, { each: true })
  recipients!: string[];
  @IsString() @MaxLength(4000) body!: string;
}
class Setting {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => Conditions)
  groups!: Conditions[];
  @Matches(/^(#[a-fA-F0-9]{6}|transparent)?$/) color!: string;
  @Matches(/^(#[a-fA-F0-9]{6}|transparent)?$/) background!: string;
  @IsObject() @ValidateNested() @Type(() => Channel) inApp!: Channel;
  @IsObject() @ValidateNested() @Type(() => Channel) email!: Channel;
}
const clock = /^(?:([01]\d|2[0-3]):[0-5]\d)?$/;
export class WarningDto {
  @IsString() @Matches(/\S/) @MaxLength(200) title!: string;
  @IsString() @MaxLength(4000) description!: string;
  @Matches(clock) from!: string;
  @Matches(clock) until!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => Setting)
  settings!: Setting[];
  @IsOptional() @IsString() version?: string;
}
const fixedDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
export function checkRule(dto: WarningDto) {
  if (dto.from && dto.until && dto.from > dto.until) unexpected();
  for (const setting of dto.settings) {
    for (const channel of [setting.inApp, setting.email]) {
      if (!channel || Array.isArray(channel) || (channel.recipients.length && !channel.body.trim())) unexpected();
    }
    for (const group of setting.groups)
      for (const c of group.all) {
        if (c.fn && (c.fn === "ROUND" ? c.field !== "exchangeRate" : !dates.includes(c.field))) unexpected();
        if (["empty", "present"].includes(c.op)) continue;
        if (!c.values.length || c.values.some((v) => !v.trim())) unexpected();
        const date = !c.fn && dates.includes(c.field);
        if (date || c.fn || c.field === "exchangeRate") {
          if (!comparison.includes(c.op) || c.values.length !== (c.op === "between" ? 2 : 1)) unexpected();
          if (
            c.values.some((v) =>
              date ? ![...dates, "today", "first", "last"].includes(v) && !fixedDate(v) : !Number.isFinite(Number(v))
            )
          )
            unexpected();
        } else if (!["in", "out"].includes(c.op)) unexpected();
      }
  }
}

export const warningColumns = {
  id: true,
  code: true,
  status: true,
  displayName: true,
  employeeId: true,
  contractTypeId: true,
  contractType: { select: { name: true } },
  type: true,
  startDate: true,
  endDate: true,
  terminatedAt: true,
  signedDate: true,
  createdAt: true,
  createdById: true,
  signerId: true,
  jobLevelId: true,
  departmentId: true,
  positionId: true,
  jobTitleId: true,
  workplaceId: true,
  terminationReason: true,
  currencyCode: true,
  exchangeRate: true,
  _count: { select: { appendices: true } },
  employee: {
    select: {
      code: true,
      fullName: true,
      userAccountId: true,
      managerId: true,
      status: true,
      positionId: true,
      jobTitleId: true,
      departmentId: true,
      manager: { select: { userAccountId: true } },
      department: { select: { headId: true, name: true } }
    }
  }
} satisfies Prisma.ContractSelect;
export type WarningRow = Prisma.ContractGetPayload<{ select: typeof warningColumns }>;
export const isoDay = (d: Date) => d.toISOString().slice(0, 10);
export function attributes(row: WarningRow, today: string): Record<string, string | null> {
  const startDate = isoDay(row.startDate),
    endDate = row.endDate && isoDay(row.endDate),
    terminatedAt = row.terminatedAt && isoDay(row.terminatedAt);
  return {
    startDate,
    endDate,
    terminatedAt,
    createdAt: isoDay(companyDay(row.createdAt)),
    signedDate: row.signedDate && isoDay(row.signedDate),
    status: displayStatus({ status: row.status, startDate, endDate, terminatedAt }, today),
    employeeId: row.employeeId,
    managerId: row.employee.managerId,
    employeeStatus: row.employee.status,
    jobLevelId: row.jobLevelId,
    name: row.displayName || row.contractType?.name || row.type,
    contractTypeId: row.contractTypeId,
    departmentId: row.departmentId ?? row.employee.departmentId,
    positionId: row.positionId ?? row.employee.positionId,
    jobTitleId: row.jobTitleId ?? row.employee.jobTitleId,
    workplaceId: row.workplaceId,
    signerId: row.signerId,
    terminationReason: row.terminationReason,
    createdById: row.createdById,
    appendix: row._count.appendices ? "yes" : "no",
    currencyCode: row.currencyCode,
    exchangeRate: row.exchangeRate
  };
}
function operand(key: string, c: Condition, values: Record<string, string | null>, today: string) {
  if (c.fn || c.field === "exchangeRate") return Number(key);
  const d = new Date(today);
  if (key === "first") d.setUTCDate(1);
  if (key === "last") d.setUTCMonth(d.getUTCMonth() + 1, 0);
  const raw = dates.includes(key) ? values[key] : ["today", "first", "last"].includes(key) ? isoDay(d) : key;
  if (!raw || !c.offset) return raw;
  const t = new Date(raw);
  if (c.unit === "day") t.setUTCDate(t.getUTCDate() + c.offset);
  else {
    const day = t.getUTCDate();
    t.setUTCMonth(t.getUTCMonth() + c.offset * (c.unit === "year" ? 12 : 1), 1);
    const last = new Date(t);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    t.setUTCDate(Math.min(day, last.getUTCDate()));
  }
  return isoDay(t);
}
export function matchesRule(s: Setting, values: Record<string, string | null>, today: string) {
  return s.groups.some((g) =>
    g.all.every((c) => {
      const raw = values[c.field];
      if (c.op === "empty") return !raw;
      if (!raw) return false;
      if (c.op === "present") return true;
      if (c.op === "in" || c.op === "out") return c.values.includes(raw) === (c.op === "in");
      const value =
        c.fn === "YEAR"
          ? Number(raw.slice(0, 4))
          : c.fn === "MONTH"
            ? Number(raw.slice(5, 7))
            : c.fn === "ROUND"
              ? Math.round(Number(raw))
              : c.field === "exchangeRate"
                ? Number(raw)
                : raw;
      const target = operand(c.values[0], c, values, today);
      if (target == null) return false;
      switch (c.op) {
        case "lt":
          return value < target;
        case "lte":
          return value <= target;
        case "gt":
          return value > target;
        case "gte":
          return value >= target;
        case "eq":
          return value === target;
        case "ne":
          return value !== target;
        case "between": {
          const end = operand(c.values[1], c, values, today);
          return end != null && value >= target && value <= end;
        }
        default:
          return false;
      }
    })
  );
}
export function warningBody(text: string, row: WarningRow, rich = false) {
  const date = (v: Date | null) => (v ? isoDay(v).split("-").reverse().join("/") : "");
  const keys: Record<string, string> = {
    personnel_name: row.employee.fullName,
    personnel_code: row.employee.code,
    code: row.code ?? "",
    date_start: date(row.startDate),
    date_finish: date(row.endDate),
    date_sign: date(row.signedDate),
    department_name: row.employee.department.name,
    name: row.displayName || row.contractType?.name || row.type
  };
  return text.replace(/\{(\w+)\}/g, (raw, k) =>
    Object.hasOwn(keys, k)
      ? rich
        ? keys[k].replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")
        : keys[k]
      : raw
  );
}
