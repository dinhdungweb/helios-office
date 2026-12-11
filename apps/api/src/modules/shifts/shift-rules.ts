import type {
  AttendancePolicy,
  LateCountMode,
  MissingPunchMode,
  Shift,
  ShiftType
} from "@prisma/client";

// Pure helpers for shift times and the rules a shift runs under (docs/design/attendance-engine.md
// §4–5). Times are minutes after midnight in the company time zone; an end at or before the start
// means the shift ends the next day.

export const MINUTES_PER_DAY = 1440;
const isMinute = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < MINUTES_PER_DAY;

export type ShiftTimes = {
  type: ShiftType;
  startMinute: number;
  endMinute: number;
  breakStartMinute?: number | null;
  breakEndMinute?: number | null;
  requiredMinutes?: number | null;
  segments?: unknown;
};

// AT-30 (1Office "Nhiều khoảng làm việc"): a shift made of several work segments.
export type ShiftSegment = { startMinute: number; endMinute: number; workUnits: number };
// A segment placed on the shift's time line: minutes from the shift start.
export type SegmentSpan = { start: number; end: number; workUnits: number };

export const MID_SHIFT_OVERTIME_MODES = ["reject", "auto", "request"] as const;
export type MidShiftOvertimeMode = (typeof MID_SHIFT_OVERTIME_MODES)[number];

// The stored list, when it is a usable list of segments (two or more); null otherwise.
export function readSegments(value: unknown): ShiftSegment[] | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const list = value.filter((item): item is ShiftSegment => !!item && typeof item === "object" && isMinute((item as ShiftSegment).startMinute) && isMinute((item as ShiftSegment).endMinute) && typeof (item as ShiftSegment).workUnits === "number");
  return list.length === value.length ? list : null;
}

// Segments laid out from the first start: each time follows the previous one, past midnight when needed.
export function segmentSpans(segments: ShiftSegment[]): SegmentSpan[] {
  const origin = segments[0].startMinute;
  let cursor = 0;
  return segments.map((segment, index) => {
    const start = index === 0 ? 0 : cursor + ((segment.startMinute - (origin + cursor)) % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    const end = start + (((segment.endMinute - segment.startMinute) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    cursor = end;
    return { start, end, workUnits: segment.workUnits };
  });
}

export function validateSegments(segments: ShiftSegment[]) {
  const errors: string[] = [];
  if (segments.length < 2) return ["Ca nhiều khoảng làm việc cần ít nhất 2 khoảng."];
  if (segments.length > 6) errors.push("Ca chỉ có tối đa 6 khoảng làm việc.");
  for (const [index, segment] of segments.entries()) {
    if (!isMinute(segment.startMinute) || !isMinute(segment.endMinute)) return [`Khoảng ${index + 1}: giờ phải nằm trong 00:00–23:59.`];
    if (segment.startMinute === segment.endMinute) errors.push(`Khoảng ${index + 1}: Từ giờ và Đến giờ không được trùng nhau.`);
    if (!(segment.workUnits > 0 && segment.workUnits <= 3)) errors.push(`Khoảng ${index + 1}: số công từ 0,01 đến 3.`);
  }
  // Laid out in order, a segment that starts before the previous one ends wraps to the next day and the
  // whole run passes 24 hours: that is how overlapping or out-of-order segments show up.
  const spans = segmentSpans(segments);
  if (spans[spans.length - 1].end >= MINUTES_PER_DAY) errors.push("Các khoảng phải nối tiếp nhau theo thứ tự và cả ca dưới 24 giờ.");
  return errors;
}

// AT-30 1Office "Ca làm thêm": Từ giờ on the main shift's start date (Hôm nay) or the next (Hôm sau),
// Đến giờ (past midnight when earlier), Kiểu Tính công (work) / Nghỉ bù (leave), Số công.
export const OVERTIME_SEGMENT_MODES = ["work", "leave"] as const;
export type OvertimeSegmentMode = (typeof OVERTIME_SEGMENT_MODES)[number];
export type OvertimeSegment = { startMinute: number; endMinute: number; nextDay: boolean; mode: OvertimeSegmentMode; workUnits: number | null };
// Minutes from midnight of the main shift's start date.
export type OvertimeSpan = { start: number; end: number; mode: OvertimeSegmentMode };

export function readOvertimeSegments(value: unknown): OvertimeSegment[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is OvertimeSegment => !!item && typeof item === "object" && isMinute((item as OvertimeSegment).startMinute) && isMinute((item as OvertimeSegment).endMinute) && (item as OvertimeSegment).startMinute !== (item as OvertimeSegment).endMinute)
    .map((item) => ({ startMinute: item.startMinute, endMinute: item.endMinute, nextDay: item.nextDay === true, mode: item.mode === "leave" ? "leave" : "work", workUnits: typeof item.workUnits === "number" ? item.workUnits : null }));
}

export function overtimeSpans(segments: OvertimeSegment[]): OvertimeSpan[] {
  return segments.map((item) => {
    const start = item.startMinute + (item.nextDay ? MINUTES_PER_DAY : 0);
    return { start, end: start + ((item.endMinute - item.startMinute + MINUTES_PER_DAY) % MINUTES_PER_DAY), mode: item.mode };
  });
}

// The main shift on the same time line: its start date's midnight is 0.
function mainSpan(shift: ShiftTimes) {
  return { start: shift.startMinute, end: shift.startMinute + shiftLengthMinutes(shift.startMinute, shift.endMinute) };
}

export function validateOvertimeSegments(shift: ShiftTimes, segments: OvertimeSegment[]) {
  const errors: string[] = [];
  if (segments.length > 6) errors.push("Ca chỉ có tối đa 6 khoảng làm thêm.");
  for (const [index, item] of segments.entries()) {
    if (!isMinute(item.startMinute) || !isMinute(item.endMinute)) return [`Ca làm thêm ${index + 1}: giờ phải nằm trong 00:00–23:59.`];
    if (item.startMinute === item.endMinute) errors.push(`Ca làm thêm ${index + 1}: Từ giờ và Đến giờ không được trùng nhau.`);
    if (item.workUnits !== null && !(item.workUnits >= 0 && item.workUnits <= 3)) errors.push(`Ca làm thêm ${index + 1}: số công từ 0 đến 3.`);
  }
  if (errors.length) return errors;
  const main = mainSpan(shift);
  const spans = overtimeSpans(segments);
  spans.forEach((span, index) => {
    if (span.start < main.end && span.end > main.start) errors.push(`Ca làm thêm ${index + 1} trùng giờ ca chính.`);
    if (spans.some((other, at) => at < index && other.start < span.end && other.end > span.start)) errors.push(`Ca làm thêm ${index + 1} trùng với khoảng làm thêm khác.`);
  });
  return errors;
}

export function isOvernight(startMinute: number, endMinute: number) {
  return endMinute <= startMinute;
}

export function shiftLengthMinutes(startMinute: number, endMinute: number) {
  return isOvernight(startMinute, endMinute) ? endMinute + MINUTES_PER_DAY - startMinute : endMinute - startMinute;
}

// Minutes from the shift start to a time of day, following the shift past midnight.
export function offsetFromStart(startMinute: number, minute: number) {
  return (minute - startMinute + MINUTES_PER_DAY) % MINUTES_PER_DAY;
}

export function breakLengthMinutes(shift: ShiftTimes) {
  if (shift.breakStartMinute == null || shift.breakEndMinute == null) return 0;
  return offsetFromStart(shift.startMinute, shift.breakEndMinute) - offsetFromStart(shift.startMinute, shift.breakStartMinute);
}

// Minutes that make a full shift: the span minus the break for fixed shifts, the configured
// amount for flexible ones.
export function requiredMinutesFor(shift: ShiftTimes) {
  if (shift.type === "flexible") return shift.requiredMinutes ?? 0;
  const segments = readSegments(shift.segments);
  if (segments) return segmentSpans(segments).reduce((sum, span) => sum + span.end - span.start, 0);
  return shiftLengthMinutes(shift.startMinute, shift.endMinute) - breakLengthMinutes(shift);
}

export function formatMinute(minute: number) {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

// Problems with a shift's times, in the words shown to HR; empty when the shift is valid.
export function validateShiftTimes(shift: ShiftTimes) {
  const errors: string[] = [];

  if (!isMinute(shift.startMinute) || !isMinute(shift.endMinute)) {
    return ["Giờ vào và giờ ra phải nằm trong 00:00–23:59."];
  }
  if (shift.startMinute === shift.endMinute) {
    errors.push("Giờ vào và giờ ra không được trùng nhau.");
  }

  const length = shiftLengthMinutes(shift.startMinute, shift.endMinute);
  const hasBreakStart = shift.breakStartMinute != null;
  const hasBreakEnd = shift.breakEndMinute != null;

  if (hasBreakStart !== hasBreakEnd) {
    errors.push("Nghỉ giữa ca cần cả giờ bắt đầu và giờ kết thúc.");
  } else if (hasBreakStart && hasBreakEnd) {
    if (!isMinute(shift.breakStartMinute) || !isMinute(shift.breakEndMinute)) {
      errors.push("Giờ nghỉ giữa ca phải nằm trong 00:00–23:59.");
    } else {
      const breakStart = offsetFromStart(shift.startMinute, shift.breakStartMinute);
      const breakEnd = offsetFromStart(shift.startMinute, shift.breakEndMinute);
      if (!(breakStart > 0 && breakEnd > breakStart && breakEnd < length)) {
        errors.push(`Nghỉ giữa ca phải nằm trong ca (${formatMinute(shift.startMinute)}–${formatMinute(shift.endMinute)}).`);
      }
    }
  }

  if (shift.type === "flexible") {
    const available = length - breakLengthMinutes(shift);
    if (!Number.isInteger(shift.requiredMinutes) || (shift.requiredMinutes as number) < 1 || (shift.requiredMinutes as number) > available) {
      errors.push(`Ca linh hoạt cần số phút làm từ 1 đến ${available} (độ dài khung trừ nghỉ).`);
    }
  }

  return errors;
}

// The rules a shift runs under: its own overrides where set, the company policy otherwise.
export type ShiftRules = {
  lateGraceMinutes: number;
  earlyGraceMinutes: number;
  lateCountMode: LateCountMode;
  missingPunchMode: MissingPunchMode;
  punchWindowBeforeMinutes: number;
  punchWindowAfterMinutes: number;
};

type RuleOverrides = Pick<
  Shift,
  "lateGraceMinutes" | "earlyGraceMinutes" | "lateCountMode" | "missingPunchMode" | "punchWindowBeforeMinutes" | "punchWindowAfterMinutes"
>;

export function resolveShiftRules(policy: Pick<AttendancePolicy, keyof ShiftRules>, shift: Partial<RuleOverrides>): ShiftRules {
  return {
    lateGraceMinutes: shift.lateGraceMinutes ?? policy.lateGraceMinutes,
    earlyGraceMinutes: shift.earlyGraceMinutes ?? policy.earlyGraceMinutes,
    lateCountMode: shift.lateCountMode ?? policy.lateCountMode,
    missingPunchMode: shift.missingPunchMode ?? policy.missingPunchMode,
    punchWindowBeforeMinutes: shift.punchWindowBeforeMinutes ?? policy.punchWindowBeforeMinutes,
    punchWindowAfterMinutes: shift.punchWindowAfterMinutes ?? policy.punchWindowAfterMinutes
  };
}
