import type { DayPenalty } from "./attendance-template-types";

const formatAmount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

export type PenaltyMinutes = { lateMinutes: number; earlyMinutes: number };

// Stale shift details must not replace the minutes on the selected board.
function violationSeconds(minutes: number, kind: "late" | "early", parts: unknown) {
  const fallback = minutes * 60;
  if (!Array.isArray(parts) || !parts.length) return fallback;
  let totalMinutes = 0;
  let totalSeconds = 0;
  for (const part of parts) {
    const min = part?.[`${kind}Minutes`];
    const sec = part?.[`${kind}Seconds`] ?? min * 60;
    if (!Number.isSafeInteger(min) || min < 0 || !Number.isSafeInteger(sec) || sec < 0) return fallback;
    totalMinutes += min;
    totalSeconds += sec;
  }
  return totalMinutes === minutes ? totalSeconds : fallback;
}

function penaltyTime(key: string, time?: PenaltyMinutes, shiftParts?: unknown) {
  const kind = key === "CAL_FINE_LATE" ? "late" : key === "CAL_FINE_SOON" ? "early" : null;
  if (!kind || !time) return "";
  const minutes = kind === "late" ? time.lateMinutes : time.earlyMinutes;
  if (!Number.isFinite(minutes) || minutes < 0) return "";
  const total = violationSeconds(minutes, kind, shiftParts);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor(total / 60) % 60;
  const seconds = total % 60;
  const duration = [
    hours && `${hours} giờ`,
    mins && `${mins} phút`,
    (seconds || total === 0) && `${seconds} giây`
  ].filter(Boolean).join(" ");
  return `\u00a0(${duration})`;
}

export function penaltyDisplay(penalties: DayPenalty[], time?: PenaltyMinutes, shiftParts?: unknown) {
  const lines = [];
  let count = 0;
  for (const { key, label, unit, amount } of penalties) {
    if (amount === 0) continue;
    const reason = label.replace(/^(Tiền|Công) phạt /, "");
    const kind = unit === "₫" ? "tiền" : "công";
    const valid = amount !== null && Number.isFinite(amount);
    if (valid) count++;
    const value = valid ? formatAmount.format(amount) : "Không tính được";
    const suffix = valid ? penaltyTime(key, time, shiftParts) : "";
    lines.push({ key, text: `Phạt ${kind} do ${reason}: ${value}${suffix}` });
  }
  return { tabLabel: count ? `Phạt (${count})` : "Phạt", lines };
}

// The two columns of the personal day popup: "Phạt tiền đi muộn", "48,000 (24 phút)".
export function penaltyRows(penalties: DayPenalty[], time?: PenaltyMinutes) {
  return penalties.filter(({ amount }) => amount !== 0).map(({ key, label, unit, amount }) => ({
    key,
    label: `Phạt ${unit === "₫" ? "tiền" : "công"} ${label.replace(/^(Tiền|Công) phạt /, "")}`,
    value: amount !== null && Number.isFinite(amount)
      ? formatAmount.format(amount) + penaltyTime(key, time).replace("\u00a0", " ") : "Không tính được"
  }));
}
