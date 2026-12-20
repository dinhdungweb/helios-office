export type ContractTableKind = "allowance" | "salary" | "history" | "allowanceDetail" | "salaryDetail";

const sum = (widths: number[]) => widths.reduce((total, width) => total + width, 0);

// Trial computes column minima once, before assigning whole percentages to
// the flexible columns. The checkbox stays fixed and the last column fills.
export function contractTableLayout(kind: ContractTableKind, initialWidth: number) {
  const checkbox = kind === "allowance" || kind === "salary";
  let minimums: number[];
  if (kind === "history") {
    const width = Math.max(609.3, initialWidth);
    minimums = [.22478, .22478, .15606, .13936, .11695, .13807].map(weight => width * weight);
  } else if (checkbox) {
    const weights = kind === "allowance"
      ? [310.8125, 82.8125, 148.765625, 131.546875]
      : [132.5, 210.828125, 76.84375, 131.546875];
    const scale = Math.max(1, (initialWidth - 50) / sum(weights));
    minimums = [50, ...weights.map(weight => Math.min(400, weight * scale))];
  } else {
    const index = 53.828125;
    const result = 87.375;
    const first = kind === "allowanceDetail" ? 167.078125 : 132.5;
    const last = kind === "allowanceDetail" ? 91.71875 : 135.40625;
    const scale = Math.max(1, (initialWidth - index - result) / (first + last));
    minimums = [index, result, Math.min(400, first * scale), Math.min(400, last * scale)];
  }
  const minimum = sum(minimums);
  const shares = minimums.map(width => Math.round(100 * width / minimum) / 100);
  return (available: number) => {
    const width = Math.max(minimum, available);
    const extra = width - minimum;
    const growth = minimums.map((floor, i) =>
      (checkbox && i === 0) || i === minimums.length - 1 ? 0 : Math.max(0, width * shares[i] - floor));
    const requested = sum(growth);
    // When the last column reaches its minimum, share the remaining space
    // proportionally instead of taking it from the checkbox or badge.
    const ratio = requested > extra ? extra / requested : 1;
    growth[growth.length - 1] = Math.max(0, extra - requested);
    return minimums.map((floor, i) => floor + growth[i] * ratio);
  };
}
