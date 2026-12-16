import { BadRequestException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { dateRange } from "./device-filter";
import {
  AUTOMATIC_TAB_FIELDS,
  automaticTabFilterWhere,
  departmentsWithChildren,
  parseAttendanceTabFilter,
} from "./attendance-tab-filter";
import { addDays, localDate } from "./engine/zoned-time";

type Where = Prisma.AutomaticAttendanceRuleWhereInput;
const invalid = () =>
  new BadRequestException("Điều kiện tìm lịch tự động không hợp lệ.");
type Department = { id: string; parentId: string | null };
function day(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d$/.test(value))
    throw invalid();
  const result = new Date(value + "T00:00:00Z");
  if (
    !Number.isFinite(result.getTime()) ||
    result.toISOString().slice(0, 10) !== value
  )
    throw invalid();
  return result;
}
function dateCriteria(c: Record<string, unknown>, today: string): Where {
  const { field, op, value } = c;
  if (field === "today") {
    const { relativeTo, offset, sign } = c;
    if (
      (relativeTo !== "startDate" && relativeTo !== "endDate") ||
      typeof offset !== "string" ||
      !/^\d{1,5}$/.test(offset) ||
      (sign !== "+" && sign !== "-")
    )
      throw invalid();
    const inverse = new Map([
      ["gte", "lte"],
      ["lte", "gte"],
      ["gt", "lt"],
      ["lt", "gt"],
      ["eq", "equals"],
    ]).get(String(op));
    if (!inverse) throw invalid();
    return {
      [relativeTo]: {
        [inverse]: day(
          addDays(today, Number(offset) * (sign === "+" ? -1 : 1)),
        ),
      },
    };
  }
  if ((field !== "startDate" && field !== "endDate") || typeof op !== "string")
    throw invalid();
  if (op === "eq") return { [field]: day(value) };
  if (op === "before" || op === "after")
    return { [field]: { [op === "before" ? "lt" : "gt"]: day(value) } };
  if (op === "between") {
    const gte = day(value),
      lte = day(c.to);
    if (gte > lte) throw invalid();
    return { [field]: { gte, lte } };
  }
  if (["before_today", "after_today", "is_today", "eq_today"].includes(op)) {
    const count = value === undefined || value === "" ? "0" : value;
    if (typeof count !== "string" || !/^\d{1,5}$/.test(count)) throw invalid();
    const when = day(
      addDays(
        today,
        op === "before_today"
          ? -Number(count)
          : op === "after_today"
            ? Number(count)
            : 0,
      ),
    );
    return {
      [field]: {
        [op === "before_today" ? "lt" : op === "after_today" ? "gt" : "equals"]:
          when,
      },
    };
  }
  if (!/^(prev|this|next)_(week|month|year)$/.test(op)) throw invalid();
  const range = dateRange(op, today)!;
  return { [field]: { gte: day(range[0]), lte: day(range[1]) } };
}
function clause(
  c: Record<string, unknown>,
  departments: Department[],
  today: string,
): Where {
  const { field, op, value } = c;
  if (
    field === "employeeIds" ||
    field === "departmentIds" ||
    field === "positionIds"
  ) {
    if (
      (op !== "in" && op !== "not_in") ||
      !Array.isArray(value) ||
      !value.length ||
      value.length > 200 ||
      !value.every((x) => typeof x === "string" && x.length && x.length <= 64)
    )
      throw invalid();
    const ids =
      field === "departmentIds"
        ? departmentsWithChildren(value, departments)
        : value;
    const condition: Where =
      field === "employeeIds"
        ? { employeeId: { in: ids } }
        : {
            employee: {
              [field === "positionIds" ? "positionId" : "departmentId"]: {
                in: ids,
              },
            },
          };
    return op === "in" ? condition : { NOT: condition };
  }
  if (
    field === "jobTitleName" ||
    field === "positionName" ||
    field === "code" ||
    field === "fullName"
  ) {
    if (
      typeof value !== "string" ||
      !value.trim() ||
      value.length > 200 ||
      (op !== "contains" && op !== "not_contains")
    )
      throw invalid();
    const text = { contains: value.trim(), mode: "insensitive" as const };
    const condition: Where = {
      employee:
        field === "positionName"
          ? { position: { name: text } }
          : field === "jobTitleName"
            ? { jobTitle: { name: text } }
            : { [field]: text },
    };
    return op === "contains" ? condition : { NOT: condition };
  }
  return dateCriteria(c, today);
}
export function automaticSearchWhere(
  raw: string,
  departments: Department[],
  today = localDate(Date.now(), "Asia/Ho_Chi_Minh"),
): Where {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw invalid();
  }
  if (!Array.isArray(data) || data.length > 10) throw invalid();
  if (!data.length || !Array.isArray(data[0]))
    return automaticTabFilterWhere(
      parseAttendanceTabFilter(raw, AUTOMATIC_TAB_FIELDS),
      departments,
    );
  const OR: Where[] = [];
  for (const group of data) {
    if (!Array.isArray(group) || group.length > 12) throw invalid();
    const AND: Where[] = [];
    for (const c of group) {
      if (!c || typeof c !== "object" || Array.isArray(c)) throw invalid();
      if (c.op === "none" && ["startDate", "endDate"].includes(c.field))
        continue;
      AND.push(clause(c, departments, today));
    }
    if (AND.length) OR.push({ AND });
  }
  return OR.length ? { OR } : {};
}
