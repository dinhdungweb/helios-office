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
import { expression, aliases } from "./template-keywords";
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
  "exchangeRate",
  "fileCount",
  "currentContract",
  "renewedFromId"
];
const comparison = ["gt", "gte", "lt", "lte", "ne", "eq", "between"];
const unexpected = () => {
  throw new BadRequestException("Kiểm tra lại điều kiện lọc, giờ nhận và nội dung cảnh báo.");
};

const numbers = ["exchangeRate", "fileCount"];
const autoDates = ["today", "first", "last", "start", "finish"];
class Term {
  @IsIn(["+", "-"]) sign!: string;
  @IsString() @MaxLength(40) value!: string;
  @IsOptional() @IsIn(["", "MONTH", "YEAR", "ROUND"]) fn?: string;
  @IsOptional() @IsIn(["day", "month", "year", "hour", "range"]) unit?: string;
  @IsOptional() @IsString() @MaxLength(10) until?: string;
}
class Formula {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(32)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => Term)
  terms!: Term[];
}
class Condition {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => Formula)
  formulas?: Formula[];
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
const fixedDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);
export function checkRule(dto: WarningDto) {
  if (dto.from && dto.until && dto.from > dto.until) unexpected();
  for (const setting of dto.settings) {
    for (const channel of [setting.inApp, setting.email]) {
      if (!channel || Array.isArray(channel) || (channel.recipients.length && !channel.body.trim())) unexpected();
    }
    for (const group of setting.groups)
      for (const c of group.all) {
        if (c.fn && (c.fn === "ROUND" ? !numbers.includes(c.field) : !dates.includes(c.field))) unexpected();
        if (["empty", "present"].includes(c.op)) {
          if (c.formulas) unexpected();
          continue;
        }
        if (!c.values.length || c.values.some((v) => !v.trim())) unexpected();
        const date = !c.fn && dates.includes(c.field);
        if (date || c.fn || numbers.includes(c.field)) {
          if (!comparison.includes(c.op) || c.values.length !== (c.op === "between" ? 2 : 1)) unexpected();
          if (c.formulas && (c.offset || c.formulas.length !== c.values.length)) unexpected();
          c.values.forEach((v, i) => {
            const terms = termsFor(c, i);
            if (!terms.length || terms[0].value !== v || terms[0].sign !== "+") unexpected();
            const derived =
              !!c.fn && c.fn !== "ROUND" && !terms[0].fn && ([...dates, ...autoDates].includes(v) || fixedDate(v));
            for (const [pos, t] of terms.entries()) {
              const day = [...dates, ...autoDates].includes(t.value) || fixedDate(t.value);
              const number =
                numbers.includes(t.value) || (/^-?\d+(?:\.\d+)?$/.test(t.value) && Number.isFinite(Number(t.value)));
              if ((date || derived) && pos > 0) {
                if (t.fn || !t.unit) unexpected();
                if (t.unit === "range") {
                  if (!fixedDate(t.value) || !t.until || !fixedDate(t.until) || t.value > t.until) unexpected();
                } else if (!/^[1-9]\d{0,4}$/.test(t.value) || t.until) unexpected();
              } else if (
                t.unit ||
                t.until ||
                (date || derived ? !day || !!t.fn : t.fn === "MONTH" || t.fn === "YEAR" ? !day : !number)
              )
                unexpected();
            }
          });
        } else if (!["in", "out"].includes(c.op) || c.formulas) unexpected();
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
  renewedFromId: true,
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
    renewedFromId: row.renewedFromId,
    currencyCode: row.currencyCode,
    exchangeRate: row.exchangeRate
  };
}
// Read existing single-offset definitions without rewriting their JSON or versions.
function termsFor(c: Condition, index: number): Term[] {
  const formula = c.formulas?.[index];
  if (formula) return formula.terms;
  const terms: Term[] = [{ sign: "+", value: c.values[index] }];
  if (!c.fn && dates.includes(c.field) && c.offset)
    terms.push({ sign: c.offset < 0 ? "-" : "+", value: String(Math.abs(c.offset)), unit: c.unit });
  return terms;
}
function operand(index: number, c: Condition, values: Record<string, string | null>, today: string) {
  const terms = termsFor(c, index);
  const resolve = (key: string) => {
    if (key === "start") return values.startDate;
    if (key === "finish") return values.endDate;
    if (numbers.includes(key) || dates.includes(key)) return values[key];
    if (!autoDates.includes(key)) return key;
    const d = new Date(today);
    if (key === "first") d.setUTCDate(1);
    if (key === "last") d.setUTCMonth(d.getUTCMonth() + 1, 0);
    return isoDay(d);
  };
  const derived =
    !!c.fn &&
    c.fn !== "ROUND" &&
    !terms[0].fn &&
    ([...dates, ...autoDates].includes(terms[0].value) || fixedDate(terms[0].value));
  if (!derived && (c.fn || numbers.includes(c.field))) {
    let total = 0;
    for (const t of terms) {
      const raw = resolve(t.value);
      if (!raw) return null;
      const n =
        t.fn === "MONTH"
          ? Number(raw.slice(5, 7))
          : t.fn === "YEAR"
            ? Number(raw.slice(0, 4))
            : t.fn === "ROUND"
              ? Math.round(Number(raw))
              : Number(raw);
      total += t.sign === "-" ? -n : n;
    }
    return Number.isFinite(total) ? total : null;
  }
  const raw = resolve(terms[0].value);
  if (!raw || !fixedDate(raw)) return null;
  const d = new Date(raw);
  for (const t of terms.slice(1)) {
    const amount =
      (t.sign === "-" ? -1 : 1) *
      (t.unit === "range" ? (Date.parse(t.until!) - Date.parse(t.value)) / 86400000 : Number(t.value));
    if (t.unit === "hour") d.setUTCHours(d.getUTCHours() + amount);
    else if (t.unit === "day" || t.unit === "range") d.setUTCDate(d.getUTCDate() + amount);
    else {
      const day = d.getUTCDate();
      d.setUTCMonth(d.getUTCMonth() + amount * (t.unit === "year" ? 12 : 1), 1);
      const last = new Date(d);
      last.setUTCMonth(last.getUTCMonth() + 1, 0);
      d.setUTCDate(Math.min(day, last.getUTCDate()));
    }
    if (!Number.isFinite(d.valueOf()) || d.getUTCFullYear() > 9999 || d.getUTCFullYear() < 1) return null;
  }
  if (derived) return c.fn === "MONTH" ? d.getUTCMonth() + 1 : d.getUTCFullYear();
  return isoDay(d);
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
              : numbers.includes(c.field)
                ? Number(raw)
                : raw;
      if (typeof value === "number" && !Number.isFinite(value)) return false;
      const target = operand(0, c, values, today);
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
          const end = operand(1, c, values, today);
          return end != null && value >= target && value <= end;
        }
        default:
          return false;
      }
    })
  );
}
export function warningBody(text: string, row: WarningRow, rich = false, extra: Record<string, string> = {}) {
  const date = (v: Date | null) => (v ? isoDay(v).split("-").reverse().join("/") : "");
  const keys: Record<string, string> = {
    ...extra,
    personnel_name: row.employee.fullName,
    personnel_code: row.employee.code,
    code: row.code ?? "",
    date_start: date(row.startDate),
    date_finish: date(row.endDate),
    date_sign: date(row.signedDate),
    department_name: row.employee.department.name,
    name: row.displayName || row.contractType?.name || row.type
  };
  const canonical = { ...keys };
  for (const [alias, field] of Object.entries(aliases)) if (Object.hasOwn(keys, alias)) canonical[field] = keys[alias];
  // Render each text node once. A field's value can itself contain braces or markup.
  const lists = (name: string) =>
    canonical[name] && canonical[name] !== "******"
      ? canonical[name].split("\n").map((v) => ({ [name]: v }))
      : undefined;
  const data = { warning: true, allowance: lists("allowance.money"), salaryexport: lists("salaryexport.money") };
  const render = (part: string, values = canonical) =>
    part.replace(rich ? /<[^>]*>|\{([^{}<>]{1,220})\}/g : /\{([^{}]{1,220})\}/g, (raw, key?: string) => {
      if (!key) return raw;
      const token = key.trim().replaceAll("&#39;", "'").replaceAll("&quot;", '"');
      let value: string;
      if (Object.hasOwn(values, token)) value = values[token];
      else if (token.includes("(")) {
        try {
          value = expression(token, canonical, values, data);
        } catch {
          return raw;
        }
      } else return raw;
      return rich
        ? value
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;")
            .replaceAll("\n", "<br>")
        : value;
    });
  if (!rich || !text.includes("<tr")) return render(text);
  return text
    .split(/(<tr\b[^>]*>(?:(?!<tr\b)[\s\S])*?<\/tr>)/gi)
    .map((part, i) => {
      if (i % 2 === 0) return render(part);
      const group = /\{\s*(allowance|salaryexport)\.\w+\s*\}/.exec(part)?.[1];
      if (!group) return render(part);
      const columns = Object.entries(canonical).filter(([key]) => key.startsWith(group + "."));
      if (!columns.length || columns.some(([, value]) => value === "******")) return render(part);
      const lines = columns.map(([key, value]) => ({ key, items: value ? value.split("\n") : [] }));
      const count = Math.max(...lines.map((line) => line.items.length));
      return Array.from({ length: count }, (_, index) => {
        const values = { ...canonical };
        for (const { key, items } of lines) values[key] = items[index] ?? "";
        return render(part, values);
      }).join("");
    })
    .join("");
}

export function warningPlainText(html: string) {
  return html
    .replace(/<br\s*\/?>|<\/(?:p|div|h[1-6]|li|tr|blockquote|pre)>/gi, "\n")
    .replace(/<\/(?:td|th)>/gi, "\t")
    .replace(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&amp;", "&")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}
