import { BadRequestException } from "@nestjs/common";
export type ReportFields = Record<string, "text" | "set" | "number" | "date">;
export const REPORT_FIELDS: ReportFields =
  {
    code: "text",
    fullName: "text",
    departmentId: "set",
    positionId: "set",
    jobTitleId: "set",
    status: "set",
    year: "number",
    advance: "number",
    remaining: "number",
    today: "date",
    periodStart: "date",
    periodEnd: "date",
    employeeId: "set",
  };
for (const group of ["total", "carryover", "annual", "seniority"])
  for (const metric of ["total", "used", "expired", "closing"])
    REPORT_FIELDS[`${group}.${metric}`] = "number";
export type ReportCondition = {
  relativeTo?: string;
  sign?: string;
  offset?: string;
  field: string;
  op: string;
  value?: string | string[];
  to?: string;
};
const OPS: Record<string, string[]> = {
  text: ["contains", "not_contains", "eq", "ne", "empty", "not_empty"],
  set: ["in", "not_in", "empty", "not_empty"],
  number: [
    "eq",
    "ne",
    "gt",
    "gte",
    "lt",
    "lte",
    "between",
    "empty",
    "not_empty",
  ],
  date: [
    "eq",
    "before",
    "after",
    "between",
    "before_today",
    "is_today",
    "after_today",
    "eq_today",
    "prev_week",
    "this_week",
    "next_week",
    "prev_month",
    "this_month",
    "next_month",
    "prev_year",
    "this_year",
    "next_year",
    "none",
  ],
};
export function parseReportFilter(
  raw?: string,
  fields: ReportFields = REPORT_FIELDS,
): ReportCondition[][] {
  if (!raw) return [];
  let data: unknown;
  try {
    if (raw.length > 24000) throw new Error();
    data = JSON.parse(raw);
  } catch {
    throw new BadRequestException("Bộ lọc không hợp lệ.");
  }
  if (
    !Array.isArray(data) ||
    data.length > 8 ||
    data.some(
      (g) =>
        !Array.isArray(g) ||
        g.length > 12 ||
        g.some(
          (c) =>
            !c ||
            typeof c.field !== "string" ||
            !Object.hasOwn(fields, c.field) ||
            (c.relativeTo !== undefined
              ? c.field !== "today" ||
                !["periodStart", "periodEnd"].includes(c.relativeTo) ||
                !["gte", "lte", "gt", "lt", "eq"].includes(c.op) ||
                !["+", "-"].includes(c.sign) ||
                typeof c.offset !== "string" ||
                !/^\d{1,5}$/.test(c.offset)
              : !OPS[fields[c.field]].includes(c.op)) ||
            (["before_today", "after_today"].includes(c.op) &&
              c.value !== undefined &&
              (typeof c.value !== "string" || !/^\d{0,5}$/.test(c.value))) ||
            (c.value !== undefined &&
              !(
                (typeof c.value === "string" && c.value.length <= 400) ||
                (Array.isArray(c.value) &&
                  c.value.length <= 100 &&
                  c.value.every(
                    (v: unknown) => typeof v === "string" && v.length <= 200,
                  ))
              )) ||
            (c.to !== undefined &&
              (typeof c.to !== "string" || c.to.length > 400)),
        ),
    )
  )
    throw new BadRequestException("Điều kiện lọc không hợp lệ.");
  return data as ReportCondition[][];
}
const fold = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .toLowerCase();
export function reportValue(row: object, field: string): unknown {
  const r = row as Record<string, unknown>;
  if (field.includes(".")) {
    const [g, k] = field.split(".");
    return (r[g] as Record<string, unknown>)?.[k];
  }
  return r[field];
}
export function matchesReport(
  row: object,
  groups: ReportCondition[][],
  today: string,
  fields: ReportFields = REPORT_FIELDS,
): boolean {
  const nonempty = groups.filter((g) => g.length);
  return (
    !nonempty.length ||
    nonempty.some((g) =>
      g.every((c) => {
        if (c.field === "today" && c.relativeTo) {
          const reference = reportValue(row, c.relativeTo);
          if (typeof reference !== "string") return false;
          const anchor = Date.parse(reference + "T00:00:00Z");
          const threshold =
            anchor + Number(c.offset) * (c.sign === "+" ? 1 : -1) * 86400000;
          const now = Date.parse(today + "T00:00:00Z");
          return c.op === "gte"
            ? now >= threshold
            : c.op === "lte"
              ? now <= threshold
              : c.op === "gt"
                ? now > threshold
                : c.op === "lt"
                  ? now < threshold
                  : now === threshold;
        }
        const raw = c.field === "today" ? today : reportValue(row, c.field);
        if (c.op === "none") return true;
        const blank =
          raw == null || raw === "" || (Array.isArray(raw) && !raw.length);
        if (c.op === "empty") return blank;
        if (c.op === "not_empty") return !blank;
        const values = Array.isArray(c.value)
          ? c.value
          : c.value
            ? [c.value]
            : [];
        if (
          !values.length &&
          !["is_today", "eq_today", "before_today", "after_today"].includes(
            c.op,
          ) &&
          !/(week|month|year)$/.test(c.op)
        )
          return true;
        const b = values[0] ?? "";
        if (fields[c.field] === "set") {
          const found = Array.isArray(raw)
            ? raw.some((v) => values.includes(String(v)))
            : values.includes(String(raw ?? ""));
          return c.op === "not_in" ? !found : found;
        }
        if (fields[c.field] === "number") {
          const x = Number(raw),
            y = Number(b);
          if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
          return c.op === "eq"
            ? x === y
            : c.op === "ne"
              ? x !== y
              : c.op === "gt"
                ? x > y
                : c.op === "gte"
                  ? x >= y
                  : c.op === "lt"
                    ? x < y
                    : c.op === "lte"
                      ? x <= y
                      : x >= y && x <= Number(c.to || b);
        }
        if (fields[c.field] === "date") {
          const d = String(raw ?? "");
          const bounds = datePeriod(c.op, today);
          if (bounds) return d >= bounds[0] && d <= bounds[1];
          if (c.op === "before_today" || c.op === "after_today") {
            const before = c.op === "before_today";
            const target = new Date(today + "T00:00:00Z");
            target.setUTCDate(
              target.getUTCDate() + (before ? -1 : 1) * Number(b),
            );
            const threshold = target.toISOString().slice(0, 10);
            return !!d && (before ? d < threshold : d > threshold);
          }
          return ["is_today", "eq_today"].includes(c.op)
            ? d === today
            : c.op === "eq"
              ? d === b
              : c.op === "before"
                ? d < b
                : c.op === "after"
                  ? d > b
                  : d >= b && d <= (c.to || b);
        }
        const a = fold(raw),
          v = fold(b);
        return c.op === "contains"
          ? a.includes(v)
          : c.op === "not_contains"
            ? !a.includes(v)
            : c.op === "eq"
              ? a === v
              : a !== v;
      }),
    )
  );
}

function datePeriod(op: string, today: string): [string, string] | null {
  const date = new Date(`${today}T00:00:00Z`),
    offset = op.startsWith("prev_") ? -1 : op.startsWith("next_") ? 1 : 0;
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  if (op.endsWith("week")) {
    const first = new Date(date);
    first.setUTCDate(
      first.getUTCDate() - ((first.getUTCDay() + 6) % 7) + offset * 7,
    );
    return [iso(first), iso(new Date(first.getTime() + 6 * 86400000))];
  }
  if (op.endsWith("month")) {
    const first = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1),
    );
    return [
      iso(first),
      iso(
        new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)),
      ),
    ];
  }
  if (op.endsWith("year")) {
    const year = date.getUTCFullYear() + offset;
    return [`${year}-01-01`, `${year}-12-31`];
  }
  return null;
}
