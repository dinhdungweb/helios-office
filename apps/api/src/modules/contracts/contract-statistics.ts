import { BadRequestException } from "@nestjs/common";
import { Type } from "class-transformer";
import {
  IsObject,
  IsArray,
  IsIn,
  IsString,
  IsDateString,
  Matches,
  MaxLength,
  ValidateNested,
  ArrayMaxSize,
  ArrayMinSize,
  IsBoolean,
  IsOptional
} from "class-validator";
import { countGroups } from "./contract-directory";
import { addDays } from "./contract-rules";

export const sources = {
  gender: "staff",
  departments: "staff",
  types: "contract",
  positions: "staff",
  education: "staff",
  decisions: "decision",
  expiring: "contract",
  insuranceUp: "insurance",
  insuranceDown: "insurance",
  total: "staff",
  left: "staff",
  joined: "staff",
  signed: "contract",
  working: "staff"
};
const common = ["employee", "employeeCode", "name", "department", "position", "jobTitle", "employeeStatus", "created", "today"];
const fields: Record<string, string[]> = {
  contract: [
    ...common,
    "code",
    "type",
    "start",
    "end",
    "signed",
    "status",
    "terminated",
    "reason",
    "workMode",
    "hours",
    "level",
    "workplace",
    "signer",
    "creator",
    "parent",
    "appendix",
    "note",
    "authorization",
    "currency",
    "rate",
    "files"
  ],
  staff: [...common, "joined", "left", "gender", "education", "working"],
  insurance: [...common, "effective", "direction"],
  decision: [...common, "decided", "kind"]
};
const dates = ["start", "end", "signed", "terminated", "created", "joined", "left", "effective", "decided", "today"];
const dateOps = [
  "before",
  "after",
  "between",
  "beforeToday",
  "today",
  "afterToday",
  "lastWeek",
  "week",
  "nextWeek",
  "lastMonth",
  "month",
  "nextMonth",
  "lastYear",
  "year",
  "nextYear",
  "soon"
];
const textOps = ["contains", "excludes", "in", "notIn"];
export class InsuranceEntry {
  @IsString() @MaxLength(72) @Matches(/^[\w-]+$/) employeeId!: string;
  @IsIn(["increase", "decrease"]) kind!: "increase" | "decrease";
  @Matches(/^\d{4}-\d\d-\d\d$/) @IsDateString({ strict: true }) effectiveDate!: string;
}
class Condition {
  @IsString() @MaxLength(32) field!: string;
  @IsIn([...textOps, ...dateOps, "eq", "neq", "empty", "filled"]) op!: string;
  @IsString() @MaxLength(240) value!: string;
}
class Group {
  @IsArray()
  @IsObject({ each: true })
  @ArrayMinSize(1)
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => Condition)
  rules!: Condition[];
}
export class Widget {
  @Matches(/^[a-zA-Z]+(#[0-9]{1,6})?$/) @MaxLength(32) id!: string;
  @IsOptional() @IsIn(Object.keys(fields)) source?: string;
  @IsOptional() @IsBoolean() mine?: boolean;
  @IsOptional() @IsIn(["count", "distinct", "sum", "average", "min", "max"]) mode?: string;
  @IsOptional() @IsIn(["hours", "rate", "employee", "parent", "signer", "files"]) column?: string;
  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => Condition)
  menu?: Condition[];
  @IsOptional()
  @IsArray()
  @IsObject({ each: true })
  @ArrayMaxSize(8)
  @ValidateNested({ each: true })
  @Type(() => Group)
  groups?: Group[];
}
export class WidgetQuery {
  @IsArray()
  @IsObject({ each: true })
  @ArrayMaxSize(48)
  @ArrayMinSize(1)
  @Type(() => Widget)
  @ValidateNested({ each: true })
  widgets!: Widget[];
}
export type MetricRow = { employeeId: string; mine: boolean; values: Record<string, string | null | undefined>; recordId?: string };
function invalid(): never {
  throw new BadRequestException("Điều kiện thống kê không hợp lệ.");
}
const day = (value: string) =>
  /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const normalize = (s: string) => s.trim().toLowerCase().normalize("NFC");
export function conditionTest(source: string, rule: Condition, now: string) {
  const { field, op, value } = rule;
  if (!fields[source].includes(field)) invalid();
  if (op === "empty" || op === "filled") return (s: string) => Boolean(s) === (op === "filled");
  if (dates.includes(field)) {
    if (textOps.includes(op)) invalid();
    const [from, to, ...rest] = value.split(",");
    if (
      ["before", "after", "between", "eq", "neq"].includes(op) &&
      (!day(from) || rest.length || (op === "between" ? !day(to) || to < from : to !== undefined))
    )
      invalid();
    if (["before", "after", "between", "eq", "neq"].includes(op))
      return (s: string) =>
        !!s &&
        (op === "before"
          ? s < from
          : op === "after"
            ? s > from
            : op === "between"
              ? s >= from && s <= to
              : op === "eq"
                ? s === from
                : s !== from);
    if (op === "beforeToday" || op === "afterToday" || op === "today")
      return (s: string) => !!s && (op === "today" ? s === now : op === "beforeToday" ? s < now : s > now);
    if (op === "soon") {
      const end = addDays(now, 45);
      return (s: string) => s >= now && s <= end;
    }
    const offset = op.startsWith("last") ? -1 : op.startsWith("next") ? 1 : 0;
    if (op.toLowerCase().endsWith("week")) {
      const first = addDays(now, offset * 7 - ((new Date(now).getUTCDay() + 6) % 7)),
        last = addDays(first, 6);
      return (s: string) => s >= first && s <= last;
    }
    const target = new Date(now.slice(0, 7) + "-01");
    const year = op.toLowerCase().endsWith("year");
    target.setUTCMonth(target.getUTCMonth() + offset * (year ? 12 : 1));
    const key = target.toISOString().slice(0, year ? 4 : 7);
    return (s: string) => s.startsWith(key);
  }
  const term = normalize(value);
  if (dateOps.includes(op) || !term) invalid();
  const set = new Set(term.split(",").map(normalize));
  return (s: string) => {
    const v = normalize(s);
    if (op === "in" || op === "notIn") return set.has(v) === (op === "in");
    if (op === "contains" || op === "excludes") return v.includes(term) === (op === "contains");
    return (v === term) === (op === "eq");
  };
}
const chart: Record<string, string> = {
  types: "type",
  positions: "position",
  departments: "department",
  gender: "gender",
  education: "education",
  decisions: "kind"
};
export function planWidget(widget: Widget, now: string) {
  if (!widget || typeof widget.id !== "string") invalid();
  const key = widget.id.split("#")[0] as keyof typeof sources;
  if (!Object.hasOwn(sources, key)) invalid();
  const source = widget.source ?? sources[key];
  if (!Object.hasOwn(fields, source) || (chart[key] && source !== sources[key])) invalid();
  const mode = widget.mode ?? (key === "expiring" ? "distinct" : "count");
  const numeric = !["count", "distinct"].includes(mode);
  if (numeric && (source !== "contract" || !["hours", "rate", "files"].includes(widget.column ?? "") || chart[key])) invalid();
  if (
    mode === "distinct" &&
    widget.column &&
    widget.column !== "employee" &&
    (source !== "contract" || !["signer", "parent", "files"].includes(widget.column))
  )
    invalid();
  const menu = (widget.menu ?? []).map((rule) => {
    const test = conditionTest(source, rule, now);
    return (row: MetricRow) => test(row.values[rule.field] ?? "");
  });
  if (widget.groups?.some((g) => !Array.isArray(g?.rules) || g.rules.some((r) => !r || typeof r.value !== "string"))) invalid();
  const groups = widget.groups?.map((g) =>
    g.rules.map((r) => {
      const test = conditionTest(source, r, now);
      return (row: MetricRow) => test(row.values[r.field] ?? "");
    })
  );
  const preset = (r: MetricRow) => {
    const v = r.values,
      month = now.slice(0, 7);
    if (key === "signed") return v.signed?.startsWith(month);
    if (key === "types") return v.status === "Đang hiệu lực";
    if (key === "expiring") return v.status === "Đang hiệu lực" && v.end && v.end <= addDays(now, 45);
    if (key === "joined") return v.joined?.startsWith(month);
    if (key === "left") return v.left?.startsWith(month) && v.employeeStatus === "Đã nghỉ việc";
    if (key === "decisions") return v.decided?.startsWith(month);
    if (source === "insurance") return v.effective?.startsWith(month) && v.direction === (key === "insuranceUp" ? "Tăng" : "Giảm");
    return key === "total" || v.working === "Có";
  };
  return {
    source,
    id: widget.id,
    calculate: (data: MetricRow[]) => {
      const rows = data.filter(
        (r) =>
          (!widget.mine || r.mine) &&
          menu.every((test) => test(r)) &&
          (groups?.length ? groups.some((g) => g.every((f) => f(r))) : groups || source !== sources[key] ? true : preset(r))
      );
      if (numeric) {
        const nums = rows
          .map((r) => r.values[widget.column!])
          .filter(Boolean)
          .map(Number)
          .filter(Number.isFinite);
        if (!nums.length) return 0;
        if (mode === "min" || mode === "max") return nums.reduce((x, y) => (mode === "min" ? Math.min(x, y) : Math.max(x, y)));
        return nums.reduce((x, y) => x + y, 0) / (mode === "average" ? nums.length : 1);
      }
      const uniqueKey = (row: MetricRow) =>
        mode !== "distinct"
          ? row.recordId
          : !widget.column || widget.column === "employee"
            ? row.employeeId
            : (row.values[widget.column + "Id"] ?? row.values[widget.column]);
      const unique =
        mode === "distinct" || source === "decision"
          ? [...new Map(rows.filter((r) => uniqueKey(r) != null).map((r) => [uniqueKey(r), r])).values()]
          : rows;
      return chart[key] ? countGroups(unique.map((row) => row.values[chart[key]])) : unique.length;
    }
  };
}
