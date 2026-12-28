// Default column tracks measured at the table minimums. Preserve Chrome's 1/64 px precision.
const widths = [
  87.78125, 273.921875, 400, 400, 104.59375, 196.90625, 103.984375, 264.546875, 81.890625, 139.625, 180, 109.34375,
];
const errorWidths = [
  87.78125, 256.328125, 400, 400, 104.59375, 196.90625, 104, 298.484375, 81.890625, 137.765625, 180, 96.796875,
];
const successWidths = [
  87.78125, 273.921875, 400, 400, 104.59375, 138.265625, 104, 60.03125, 82, 139.625, 180, 109.34375,
];
const standard = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  errors = [0, 1, 2, 7, 11, 4, 5, 8, 9],
  success = [0, 1, 2, 3, 4, 5, 7, 9];

export function historyColumns(filter: string) {
  const defaults = filter === "failed" ? errors : filter === "sent" ? success : standard;
  const sizes = filter === "failed" ? errorWidths : filter === "sent" ? successWidths : widths;
  return { defaults, sizes };
}

// Trial freezes the minimums on entry. On resize, the browser redistributes
// spare space by percentage, leaving the last field to absorb the remainder.
export function historyTracks(ids: number[], sizes: number[], total: number, viewport: number, scrollbar = 6) {
  const selection = 50;
  const available = Math.max(total, viewport - 70 - 16 - scrollbar - selection);
  let remainder = available;
  const minimums = ids.map((id, index) => {
    const width = index === ids.length - 1 ? remainder : Math.floor(((sizes[id] * available) / total) * 64) / 64;
    remainder -= width;
    return Math.min(400, width);
  });
  const sum = minimums.reduce((a, b) => a + b, selection);
  return minimums.map((minWidth, i) => ({
    minWidth,
    width: i === ids.length - 1 ? undefined : Math.round((minWidth * 100) / sum) + "%",
  }));
}

// Map visual positions back to field IDs. During a preference change, the
// next render may already include a field that was hidden during measurement.
export function historyResultSizes(ids: number[], measured: number[], defaults: number[]) {
  const sizes = [...defaults];
  ids.forEach((id, index) => {
    const width = measured[index];
    if (Number.isFinite(width) && width > 0) sizes[id] = Math.min(400, width);
  });
  return sizes;
}
