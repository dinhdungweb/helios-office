// The roster already holds everyone the viewer may see, so its search panel filters in the browser.
export type ScheduleCondition = { field: string; op: string; value?: string | string[]; to?: string };
type Values = Record<string, string | string[] | undefined>;

const OPS: Record<string, string[]> = {
  text: ["contains", "not_contains", "eq", "ne", "empty", "not_empty"],
  set: ["in", "not_in", "empty", "not_empty"],
  date: ["eq", "before", "after", "between", "before_today", "is_today", "after_today", "eq_today", "prev_week", "this_week", "next_week", "prev_month", "this_month", "next_month", "prev_year", "this_year", "next_year", "none"]
};
const KINDS: Record<string, "text" | "set" | "date"> = { templateId: "set", today: "date", code: "text", fullName: "text", departmentId: "set", positionId: "set", jobTitleId: "set", shiftId: "set" };
const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

// Trial finds people by any part of the name, accents optional, or of the code.
export function findPeople<T extends { fullName: string; code: string }>(people: T[], query: string) {
  const text = fold(query.trim());
  return people.filter(({ fullName, code }) => fold(fullName).includes(text) || fold(code).includes(text));
}

export function parseScheduleFilter(raw: string | null | undefined): ScheduleCondition[][] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(data)) return [];
    const valid = data.every((group) => Array.isArray(group) && group.every((condition: Partial<ScheduleCondition> | null) =>
      condition && typeof condition.field === "string" && Object.hasOwn(KINDS, condition.field) && OPS[KINDS[condition.field]].includes(condition.op ?? "")
      && (condition.value === undefined || typeof condition.value === "string" || (Array.isArray(condition.value) && condition.value.every((value) => typeof value === "string")))
      && (condition.to === undefined || typeof condition.to === "string")));
    return valid ? (data as ScheduleCondition[][]).filter((group) => group.length) : [];
  } catch {
    return [];
  }
}

// "Loại bảng công": the templates whose members the page has to ask the API for.
export function scheduleTemplateIds(groups: ScheduleCondition[][]) {
  const ids = groups.flat().filter(({ field }) => field === "templateId").flatMap(({ value }) => [value ?? []].flat());
  return [...new Set(ids.filter((id) => /^[\w-]{1,100}$/.test(id)))].slice(0, 10);
}

// "Ngày hiện tại" compares today itself, so it holds for everyone or for no one.
function matchesToday({ op, value, to }: ScheduleCondition, today: string) {
  const day = typeof value === "string" ? value : "";
  if (["none", "is_today", "eq_today", "this_week", "this_month", "this_year"].includes(op)) return true;
  if (/^(prev|next)_/.test(op)) return false;
  if (op === "before_today" || op === "after_today") return false;
  if (!day && !(op === "between" && to)) return true;
  if (op === "eq") return today === day;
  if (op === "before") return today < day;
  if (op === "after") return today > day;
  return today >= day && today <= (to || day);
}

export function matchesSchedule(row: Values, groups: ScheduleCondition[][], today = "") {
  return !groups.length || groups.some((group) => group.every((condition) => {
    const { field, op, value } = condition;
    if (KINDS[field] === "date") return matchesToday(condition, today);
    const own = [row[field] ?? []].flat().filter(Boolean);
    if (op === "empty") return !own.length;
    if (op === "not_empty") return own.length > 0;
    const wanted = [value ?? []].flat().filter(Boolean);
    if (!wanted.length) return true;
    if (KINDS[field] === "set") return own.some((item) => wanted.includes(item)) === (op === "in");
    const text = fold(own.join(" "));
    const target = fold(wanted[0]);
    if (op === "contains") return text.includes(target);
    if (op === "not_contains") return !text.includes(target);
    return (text === target) === (op === "eq");
  }));
}
