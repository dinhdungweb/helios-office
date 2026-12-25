import type { DayPenalty } from "./attendance-template-types";

const formatAmount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

export function penaltyDisplay(penalties: DayPenalty[]) {
  const lines = [];
  let count = 0;
  for (const { key, label, unit, amount } of penalties) {
    if (amount === 0) continue;
    const reason = label.replace(/^(Tiền|Công) phạt /, "");
    const kind = unit === "₫" ? "tiền" : "công";
    const valid = amount !== null && Number.isFinite(amount);
    if (valid) count++;
    const value = valid ? formatAmount.format(amount) : "Không tính được";
    lines.push({ key, text: `Phạt ${kind} do ${reason}: ${value}` });
  }
  return { tabLabel: count ? `Phạt (${count})` : "Phạt", lines };
}
