export const metricNames: Record<string, string> = {
  gender: "Biểu đồ nhân sự theo giới tính",
  departments: "Biểu đồ nhân sự theo phòng ban",
  types: "Biểu đồ nhân sự theo loại hợp đồng",
  positions: "Biểu đồ nhân sự theo vị trí",
  education: "Biểu đồ nhân sự theo trình độ học vấn",
  decisions: "Biểu đồ các quyết định trong tháng",
  expiring: "NS sắp hết hạn hợp đồng",
  insuranceUp: "Số bảo hiểm tăng",
  insuranceDown: "Số bảo hiểm giảm",
  total: "Tổng số nhân sự",
  left: "Nhân sự nghỉ việc",
  joined: "Nhân sự mới",
  signed: "Hợp đồng nhân sự mới",
  working: "Nhân sự đang làm việc"
};
export const metricKeys = Object.keys(metricNames);
export function metricKey(id: string) {
  return id.split("#")[0];
}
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
  ...metricNames,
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
      (area === "widgets" && sections.length > 7)
    )
      return base;
    const items = sections.flat();
    if (
      items.some(
        (x) =>
          typeof x !== "string" ||
          !(area === "widgets"
            ? widgetKeys.includes(x) || (metricKeys.includes(metricKey(x)) && /^[a-zA-Z]+#[0-9]{1,6}$/.test(x))
            : base.flat().includes(x))
      ) ||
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

export const widgetKeys = [...defaults.widgets.flat(), "custom", ...metricKeys];
export const shapes = [
  { name: "3 cột", ratios: [1, 1, 1] },
  { name: "2 cột", ratios: [1, 1] },
  { name: "2 cột (trái)", ratios: [1, 2] },
  { name: "2 cột (phải)", ratios: [2.064, 1] },
  { name: "1 cột", ratios: [1] },
  ...[
    [2, 1],
    [1, 2],
    [1, 1],
    [1, 1, 1],
    [2, 1],
    [1, 2]
  ].map((body, i) => {
    const top = i < 2 ? 3 : 4;
    return { name: "Layout " + (i + 1), top, ratios: [...Array<number>(top).fill(1), ...body] };
  })
];
export function reshape(rows: string[][], n: number) {
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? rows.slice(i).flat() : (rows[i] ?? [])));
}
export type Rule = { field: string; op: string; value: string };
export type Scope = "staff" | "contract" | "insurance" | "decision";
export type MetricQuery = {
  source?: Scope;
  mine?: boolean;
  groups?: { rules: Rule[] }[];
  mode?: "count" | "distinct" | "min" | "max" | "average" | "sum";
  column?: "hours" | "rate" | "signer" | "employee" | "parent" | "files";
  menu?: Rule[];
};
export type Appearance = MetricQuery & {
  label: string;
  description: string;
  color: string;
  kind: "pie" | "bar" | "number";
  menuFields?: string[];
  layout?: number;
  align?: "left" | "center" | "right";
  background?: string;
  border?: boolean;
  digits?: number;
};
export function presetSource(id: string): Scope {
  return ["types", "signed", "expiring"].includes(id)
    ? "contract"
    : id === "decisions"
      ? "decision"
      : id.startsWith("insurance")
        ? "insurance"
        : "staff";
}
export function defaultRules(id: string): Rule[] {
  const date = (field: string): Rule => ({ field, op: "month", value: "" });
  const eq = (field: string, value: string): Rule => ({ field, value, op: "eq" });
  switch (id) {
    case "signed":
      return [date("signed")];
    case "left":
      return [date("left"), eq("employeeStatus", "Đã nghỉ việc")];
    case "joined":
      return [date("joined")];
    case "types":
      return [eq("status", "Đang hiệu lực")];
    case "expiring":
      return [eq("status", "Đang hiệu lực"), { field: "end", op: "soon", value: "" }];
    case "decisions":
      return [date("decided")];
    case "insuranceUp":
    case "insuranceDown":
      return [eq("direction", id === "insuranceUp" ? "Tăng" : "Giảm"), date("effective")];
    case "total":
      return [];
    default:
      return [eq("working", "Có")];
  }
}
function readMetric(item: Appearance): Partial<Appearance> {
  const out: Partial<Appearance> = {};
  if (item.source && ["contract", "insurance", "staff", "decision"].includes(item.source)) out.source = item.source;
  if (typeof item.mine === "boolean") out.mine = item.mine;
  if (item.mode && ["count", "distinct", "min", "max", "average", "sum"].includes(item.mode)) out.mode = item.mode;
  if (item.column && ["hours", "rate", "employee", "signer", "parent", "files"].includes(item.column)) out.column = item.column;
  if (Array.isArray(item.menuFields))
    out.menuFields = [...new Set(item.menuFields.filter((f) => typeof f === "string" && /^[a-zA-Z]{1,32}$/.test(f)))].slice(0, 12);
  if (item.align && ["left", "center", "right"].includes(item.align)) out.align = item.align;
  if (item.layout !== undefined && [0, 1, 2, 3].includes(item.layout)) out.layout = item.layout;
  if (item.digits !== undefined && [0, 1, 2, 3].includes(item.digits)) out.digits = item.digits;
  if (typeof item.border === "boolean") out.border = item.border;
  if (typeof item.background === "string" && /^#[a-f0-9]{6}$/i.test(item.background)) out.background = item.background;
  if (
    Array.isArray(item.groups) &&
    item.groups.length <= 8 &&
    item.groups.every(
      (g) =>
        Array.isArray(g?.rules) &&
        g.rules.length > 0 &&
        g.rules.length <= 12 &&
        g.rules.every(
          (r: Rule) =>
            typeof r?.field === "string" &&
            /^[a-zA-Z]{1,32}$/.test(r.field) &&
            typeof r.op === "string" &&
            /^[a-zA-Z]{1,32}$/.test(r.op) &&
            typeof r.value === "string" &&
            r.value.length <= 240
        )
    )
  ) {
    out.groups = item.groups.map((g) => ({ rules: g.rules.map(({ field, op, value }) => ({ field, op, value })) }));
  }
  return out;
}

export function readBoard(raw: string | null): {
  rows: string[][];
  shape: (typeof shapes)[number];
  settings?: Record<string, Appearance>;
} {
  try {
    const board = JSON.parse(raw ?? "null");
    const shape = shapes.find((item) => item.name === board?.shape);
    if (shape) {
      const rows = parseLayout("widgets", JSON.stringify(board.rows));
      if (rows.length === shape.ratios.length) {
        const settings: Record<string, Appearance> = {};
        for (const id of rows.flat()) {
          const item = board.settings?.[id];
          if (
            metricKeys.includes(metricKey(id)) &&
            typeof item?.label === "string" &&
            typeof item.description === "string" &&
            /^#[a-fA-F0-9]{6}$/.test(item.color) &&
            ["pie", "bar", "number"].includes(item.kind)
          )
            settings[id] = {
              label: item.label.slice(0, 120),
              description: item.description.slice(0, 240),
              color: item.color,
              kind: item.kind,
              ...readMetric(item)
            };
        }
        return Object.keys(settings).length ? { rows, shape, settings } : { rows, shape };
      }
    }
  } catch {
    /* Discard incomplete browser preferences. */
  }
  return { rows: defaults.widgets, shape: shapes[3] };
}
