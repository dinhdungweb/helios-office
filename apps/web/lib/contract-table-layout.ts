export type ContractTableKind = "allowance" | "salary" | "history" | "allowanceDetail" | "salaryDetail";

const sum = (widths: number[]) => widths.reduce((total, width) => total + width, 0);

// Blink resolves table tracks in 1/64 CSS px. Distribute the remainder
// before applying the 400px cap, so a capped name never widens its neighbour.
const track = (width: number) => Math.floor(width * 64) / 64;

function initialTracks(weights: number[], available: number) {
  const total = sum(weights);
  if (available <= total) return weights;
  const widths = weights.map(weight => track(available * weight / total));
  widths[widths.length - 1] += available - sum(widths);
  return widths;
}

// Trial computes column minima once, before assigning whole percentages to
// the flexible columns. The checkbox stays fixed and the last column fills.
export function contractTableLayout(kind: ContractTableKind, initialWidth: number) {
  const checkbox = kind === "allowance" || kind === "salary";
  let minimums: number[];
  if (kind === "history") {
    minimums = initialTracks([136.96875, 136.96875, 95.09375, 84.921875, 71.265625, 84.09375], initialWidth);
  } else if (checkbox) {
    const weights = kind === "allowance"
      ? [310.8125, 82.8125, 148.765625, 131.546875]
      : [132.5, 210.828125, 76.84375, 131.546875];
    minimums = [50, ...initialTracks(weights, initialWidth - 50).map(width => Math.min(400, width))];
  } else {
    const index = 53.828125;
    const result = 87.375;
    const first = kind === "allowanceDetail" ? 167.078125 : 132.5;
    const last = kind === "allowanceDetail" ? 91.71875 : 135.40625;
    minimums = [index, result, ...initialTracks([first, last], initialWidth - index - result).map(width => Math.min(400, width))];
  }
  const minimum = sum(minimums);
  const shares = minimums.map(width => Math.round(100 * width / minimum));
  return (available: number) => {
    const width = Math.max(minimum, available);
    const extra = width - minimum;
    const growth = minimums.map((floor, i) =>
      (checkbox && i === 0) || i === minimums.length - 1 ? 0 : Math.max(0, track(width * shares[i] / 100) - floor));
    const requested = sum(growth);
    // When the last column reaches its minimum, share the remaining space
    // proportionally instead of taking it from the checkbox or badge.
    if (requested > extra) {
      const lastGrowing = growth.map(value => value > 0).lastIndexOf(true);
      const widths = minimums.map((floor, i) => floor + track(growth[i] * extra / requested));
      widths[lastGrowing] += width - sum(widths);
      return widths;
    }
    growth[growth.length - 1] = extra - requested;
    return minimums.map((floor, i) => floor + growth[i]);
  };
}
