export const defaults = {
  row: [
    ["quick", "sign", "terminate", "create", "appendix"],
    ["template", "file"],
    ["edit", "remove", "copy", "detail"]
  ],
  detail: [
    ["monitor", "sign", "terminate", "create", "appendix"],
    ["template", "file"],
    ["edit", "remove", "copy", "history"],
    ["layout"]
  ],
  widgets: [
    ["general", "liquidation", "salary", "appendices"],
    ["related", "discussion", "files"]
  ]
};
export type Area = keyof typeof defaults;
export const actionNames: Record<string, string> = {
  quick: "Xem nhanh",
  sign: "Tạo hồ sơ ký số",
  terminate: "Thanh lý hợp đồng",
  create: "Tạo mới hợp đồng",
  appendix: "Thêm phụ lục hợp đồng",
  template: "Biểu mẫu",
  file: "Thêm tài liệu",
  edit: "Sửa",
  remove: "Xóa",
  copy: "Nhân bản",
  detail: "Chi tiết",
  history: "Lịch sử hoạt động",
  layout: "Sắp xếp bố cục",
  monitor: "1AI Monitor",
  general: "Thông tin chung",
  salary: "Lương và phụ cấp",
  liquidation: "Thanh lý hợp đồng",
  custom: "Trường tùy biến",
  appendices: "Danh sách phụ lục",
  discussion: "Thảo luận và lịch sử hoạt động",
  files: "Đính kèm",
  related: "Liên quan"
};

export function parseLayout(area: Area, raw: string | null): string[][] {
  const base = defaults[area];
  if (!raw) return base;
  try {
    const sections: unknown = JSON.parse(raw);
    if (
      !Array.isArray(sections) ||
      !sections.length ||
      sections.length > 15 ||
      !sections.every(Array.isArray) ||
      (area === "widgets" && sections.length > 3)
    )
      return base;
    const items = sections.flat();
    if (
      items.some((x) => typeof x !== "string" || !(area === "widgets" ? widgetKeys : base.flat()).includes(x)) ||
      new Set(items).size !== items.length
    )
      return base;
    if (area === "widgets" && !items.includes("general")) return base;
    return sections;
  } catch {
    return base;
  }
}
export function moveItem(rows: string[][], key: string, to: number, position: number) {
  const next = rows.map((row) => row.filter((x) => x !== key));
  if (next[to]) next[to].splice(Math.max(position, 0), 0, key);
  return next;
}

export const widgetKeys = [...defaults.widgets.flat(), "custom"];
export const shapes = [
  { name: "3 cột", ratios: [1, 1, 1] },
  { name: "2 cột", ratios: [1, 1] },
  { name: "2 cột (trái)", ratios: [1, 2] },
  { name: "2 cột (phải)", ratios: [2.064, 1] },
  { name: "1 cột", ratios: [1] }
];
export function reshape(rows: string[][], n: number) {
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? rows.slice(i).flat() : (rows[i] ?? [])));
}
export function readBoard(raw: string | null) {
  try {
    const board = JSON.parse(raw ?? "null");
    const shape = shapes.find((item) => item.name === board?.shape);
    if (shape) {
      const rows = parseLayout("widgets", JSON.stringify(board.rows));
      if (rows.length === shape.ratios.length) return { rows, shape };
    }
  } catch {
    /* Discard incomplete browser preferences. */
  }
  return { rows: defaults.widgets, shape: shapes[3] };
}
