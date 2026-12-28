// The roster already holds everyone the viewer may see, so its search panel filters in the browser.
export type ScheduleCondition = { field: string; op: string; value?: string | string[] };
type Values = Record<string, string | string[] | undefined>;

const OPS: Record<string, string[]> = {
  text: ["contains", "not_contains", "eq", "ne", "empty", "not_empty"],
  set: ["in", "not_in", "empty", "not_empty"]
};
const KINDS: Record<string, "text" | "set"> = { code: "text", fullName: "text", departmentId: "set", positionId: "set", jobTitleId: "set", shiftId: "set" };
const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export function parseScheduleFilter(raw: string | null | undefined): ScheduleCondition[][] {
  try {
    const data: unknown = JSON.parse(raw ?? "[]");
    if (!Array.isArray(data)) return [];
    const valid = data.every((group) => Array.isArray(group) && group.every((condition: Partial<ScheduleCondition> | null) =>
      condition && typeof condition.field === "string" && Object.hasOwn(KINDS, condition.field) && OPS[KINDS[condition.field]].includes(condition.op ?? "")
      && (condition.value === undefined || typeof condition.value === "string" || (Array.isArray(condition.value) && condition.value.every((value) => typeof value === "string")))));
    return valid ? (data as ScheduleCondition[][]).filter((group) => group.length) : [];
  } catch {
    return [];
  }
}

export function matchesSchedule(row: Values, groups: ScheduleCondition[][]) {
  return !groups.length || groups.some((group) => group.every(({ field, op, value }) => {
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
