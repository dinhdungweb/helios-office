import type { AttendanceDayResult, MyScheduleDay } from "./attendance-api";

export type AttendanceTone = "success" | "danger" | "warning" | "muted" | "info";
export type AttendancePresentation = { score: string; tone: AttendanceTone; symbols: string[]; timeTone?: AttendanceTone; leaveLabel?: string; description?: string };

const hours = (minutes: number) => String(Number((minutes / 60).toFixed(2)));
const isHoliday = (schedule?: MyScheduleDay) => !!schedule?.holiday && schedule.holiday.type !== "compensatory_workday";

export function attendanceCredit(result: AttendanceDayResult, schedule?: MyScheduleDay) {
  const shift = result.shift?.requiredMinutes != null && result.shift.workUnits > 0 ? result.shift : schedule?.shift;
  const totalPaid = Math.max(0, result.paidLeaveUnits);
  const holiday = result.status === "holiday" || (result.holidayType != null && result.holidayType !== "compensatory_workday");
  const explicitLeave = (result.leave ?? []).filter(leave => leave.paid).reduce((sum, leave) => sum + leave.units, 0);
  const paidRequests = holiday ? Math.min(totalPaid, explicitLeave) : totalPaid;
  const holidayPaid = Math.max(0, totalPaid - paidRequests);
  const onlinePaid = Math.min(paidRequests, (result.leave ?? []).filter(leave => leave.paid && leave.symbol === "ONL").reduce((sum, leave) => sum + leave.units, 0));
  const leavePaid = Math.max(0, paidRequests - onlinePaid);
  const leaveUnpaid = (result.leave ?? []).filter(leave => !leave.paid && leave.symbol !== "ONL").reduce((sum, leave) => sum + leave.units, 0);
  const creditedMinutes = shift && shift.requiredMinutes != null && shift.workUnits > 0 ? totalPaid * shift.requiredMinutes / shift.workUnits : 0;
  const worked = Math.max(0, result.workedMinutes);
  // Do not claim the same shift hours twice on partly paid leave with overlapping punches.
  const minutes = shift?.requiredMinutes != null ? Math.max(worked, Math.min(worked + creditedMinutes, shift.requiredMinutes)) : worked;
  return { workUnits: result.workUnits, leavePaid, onlinePaid, holidayPaid, leaveUnpaid, minutes, creditedMinutes };
}

export function presentAttendanceDay(result: AttendanceDayResult | undefined, schedule: MyScheduleDay | undefined, temporal: "past" | "today" | "future"): AttendancePresentation {
  const shift = schedule?.shift;
  const elapsed = temporal === "past";
  const plain = (score: string, tone: AttendanceTone, symbols: string[] = [], description?: string): AttendancePresentation => ({ score, tone, symbols, description });
  if (!result) {
    if (schedule && !schedule.employed) return plain("–", "muted", [], "Ngoài thời gian làm việc");
    if (isHoliday(schedule)) return plain("0", temporal === "future" ? "muted" : "danger", ["L"], schedule?.holiday?.name);
    if (schedule && !shift) return plain("N", elapsed ? "success" : "muted");
    if (!schedule) return plain("–", "muted");
    if (temporal === "future") return plain("0", "muted");
    if (temporal === "today") return plain("0", "info");
    // Uncalculated days are not proof that the employee was absent.
    return plain("0", "warning", [], "Chưa có kết quả công");
  }

  const credit = attendanceCredit(result, schedule);
  const leave = result.leave ?? [];
  const symbols = [...new Set(leave.flatMap(item => [item.symbol, ...(!item.paid && item.symbol !== "KL" ? ["KL"] : [])]))];
  const approved = new Set(result.approvedRequestTypes);
  const mission = result.flags.includes("business_trip") || approved.has("business_trip");
  const markers = [
    ["checkin_out", "IO"], ["shift_change", "ĐC"], ["work_regime", "CĐ"],
    ["overtime", "+"], ["shift_extension", "T"], ["business_trip", "CT"], ["absence", "V"]
  ];
  if (mission) approved.add("business_trip");
  for (const [type, marker] of markers) {
    if (approved.has(type) && !symbols.includes(marker)) symbols.push(marker);
  }
  const names = leave.map(item => item.name).join(", ");
  const leaveLabel = leave.length ? (symbols.includes("ONL") ? "Làm online" : "Xin nghỉ") : undefined;
  const hasHoliday = result.status === "holiday" || (result.holidayType != null && result.holidayType !== "compensatory_workday");
  if (hasHoliday) {
    return { ...plain(hours(credit.minutes), "danger", ["L", ...symbols], schedule?.holiday?.name ?? "Nghỉ lễ"), leaveLabel };
  }
  if (result.status === "day_off") {
    if (symbols.length) {
      const minutes = Math.max(credit.minutes, result.outsideShiftMinutes ?? 0, result.overtimeMinutes ?? 0);
      return { ...plain(hours(minutes), elapsed ? "success" : "muted", symbols, names || undefined), leaveLabel };
    }
    return result.outsideShiftMinutes > 0 ? plain(hours(result.outsideShiftMinutes), "success", [], "Làm ngày nghỉ") : plain("N", elapsed ? "success" : "muted");
  }
  if (result.status === "leave") {
    // Missing metadata on an older result cannot identify a particular leave type.
    return { ...plain(hours(credit.minutes), credit.leavePaid + credit.onlinePaid > 0 ? "success" : "warning", symbols.length ? symbols : credit.leavePaid > 0 ? ["P"] : [], names || "Nghỉ phép đã duyệt"), leaveLabel: leaveLabel ?? "Xin nghỉ" };
  }

  if (result.status === "pending") {
    return { ...plain(hours(credit.minutes), temporal === "future" ? "muted" : "info", symbols, "Chưa hết ca"), leaveLabel };
  }
  const late = result.lateMinutes > 0 || result.earlyMinutes > 0 || ["late", "early_leave", "late_and_early"].includes(result.status);
  const missing = result.status === "absent" || result.status === "missing_checkin" || result.status === "missing_checkout";
  const absence = (result.flags.includes("absence") || approved.has("absence")) && !mission;
  const incompleteToday = temporal === "today" && missing && result.status !== "absent";
  // An approved extra shift can earn hours even when there is no regular
  // attendance. The calendar score must not add those hours to ordinary pay.
  const extra = (approved.has("overtime") || approved.has("shift_extension")) ? result.overtimeMinutes ?? 0 : 0;
  if (missing && !incompleteToday && credit.minutes === 0 && extra > 0) {
    return plain(hours(extra), "warning", symbols, "Giờ làm thêm đã duyệt, thiếu chấm công ca chính");
  }
  if (approved.has("shift_change") && result.status === "absent" && !result.checkIn && !result.checkOut && !credit.minutes) {
    return plain("×", "warning", symbols, "Đã đổi ca, chưa có giờ chấm");
  }
  if ((absence || (missing && !approved.has("checkin_out"))) && !incompleteToday) symbols.push("V");
  const required = result.shift?.requiredMinutes ?? shift?.requiredMinutes;
  const partialAbsence = absence && (required == null || credit.minutes < required);
  const showLate = late && !incompleteToday && !(partialAbsence && approved.has("absence") && !result.checkIn && !result.checkOut && !result.punchCount);
  const tone = incompleteToday ? "info" : showLate ? "danger" : missing || partialAbsence ? "warning" : "success";
  const description = names || (mission ? "Công tác" : undefined) || (missing && !incompleteToday ? "Vắng hoặc thiếu lượt chấm" : undefined);
  return { score: hours(credit.minutes), tone, symbols: [...new Set(symbols)], timeTone: showLate ? "danger" : undefined, leaveLabel, description };
}
