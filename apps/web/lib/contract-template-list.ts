import type { ContractTemplate } from "./contract-templates-api";

export const columns = [
  "Loại",
  "Tên biểu mẫu",
  "Đối tượng",
  "Áp dụng cho",
  "Ngày sửa",
  "Ngày tạo",
  "Người sửa",
  "Người tạo",
  "Mô tả",
];
export const objects = {
  contract: "Hợp đồng lao động",
  appendix: "Phụ lục hợp đồng",
  both: "Hợp đồng và phụ lục",
};
export const sortable = [2, 0, 4, 5, 6, 7, 1];
export type Sorting = { column: number; descending: boolean } | null;
export const defaultLayout = { order: columns.map((_, i) => i), hidden: [8], sort: null as Sorting };
export type Layout = typeof defaultLayout;

export function readLayout(json: string | null): Layout {
  if (!json) return defaultLayout;
  try {
    const parsed = JSON.parse(json);
    // Older versions stored just the indices of hidden columns.
    const layout = Array.isArray(parsed) ? { ...defaultLayout, hidden: [...parsed, 8] } : parsed;
    const { order, hidden, sort } = layout;
    const valid = (ids: number[]) =>
      Array.isArray(ids) &&
      new Set(ids).size === ids.length &&
      ids.every((i) => Number.isInteger(i) && i >= 0 && i < columns.length);
    if (
      valid(order) &&
      order.length === columns.length &&
      valid(hidden) &&
      hidden.length < columns.length &&
      (sort === null || (sortable.includes(sort.column) && typeof sort.descending === "boolean"))
    ) {
      return { order, hidden, sort };
    }
  } catch {
    /* Ignore corrupted browser preferences. */
  }
  return defaultLayout;
}

export function moveField(order: number[], from: number, to: number) {
  const start = order.indexOf(from),
    end = order.indexOf(to);
  if (start < 0 || end < 0 || end === start) return order;
  const next = order.slice();
  next.splice(start, 1);
  next.splice(end, 0, from);
  return next;
}

const compare = new Intl.Collator("vi", { sensitivity: "base", numeric: true });
export function sortTemplates(rows: ContractTemplate[], sort: Sorting) {
  if (!sort) return rows;
  const value = (row: ContractTemplate) => {
    switch (sort.column) {
      case 0:
        return row.fileName.split(".").pop() ?? "";
      case 1:
        return row.name;
      case 2:
        return objects[row.target];
      case 4:
        return row.updatedAt;
      case 5:
        return row.createdAt;
      case 6:
        return row.updatedBy;
      case 7:
        return row.createdBy;
      default:
        return "";
    }
  };
  return rows.slice().sort((a, b) => {
    const left = value(a),
      right = value(b);
    const delta =
      sort.column === 4 || sort.column === 5 ? Date.parse(left) - Date.parse(right) : compare.compare(left, right);
    return sort.descending ? -delta : delta;
  });
}

// Intrinsic column widths measured on Trial before the grid stretches to fill
// its scroll container. The two tabs have different document and date content.
const naturalWidths = {
  normal: [53.828125, 400, 146.671875, 99, 105.0625, 105.0625, 84.78125, 82.90625],
  signed: [53.828125, 372.65625, 146.671875, 99, 104.5625, 104.625, 84.78125, 82.90625],
};

export function templateColumnSizes(available: number, signing: boolean) {
  const natural = signing ? naturalWidths.signed : naturalWidths.normal;
  const checkbox = 50;
  const intrinsic = natural.reduce((sum, n) => sum + n, 0);
  const space = Math.max(intrinsic, available - checkbox);
  // Chromium lays out table cells in 1/64 CSS pixel units. Keep the remainder
  // on the final cell before limiting the template title's minimum to 400px.
  let left = space;
  const min = natural.map((width, i) => {
    const scaled = i === natural.length - 1 ? left : Math.floor(((width * space) / intrinsic) * 64) / 64;
    left -= scaled;
    return i === 1 ? Math.min(400, scaled) : scaled;
  });
  const total = min.reduce((sum, n) => sum + n, checkbox);
  return min.map((minWidth, i) => ({
    minWidth,
    width: i === min.length - 1 ? undefined : Math.round((minWidth * 100) / total) + "%",
  }));
}

type Activity = { file: boolean; action: string; at: string };
export function activityKind(item: Activity) {
  return item.action.endsWith(".create") ? "Tạo mới" : item.file ? "Upload file mới" : "Chỉnh sửa";
}
const dayFormatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
export function activityDate(instant: string) {
  return dayFormatter.format(new Date(instant));
}
export function matchesActivity(item: Activity, filter: { from: string; to: string; kind: string }) {
  const day = activityDate(item.at);
  return (
    (!filter.from || filter.from <= day) &&
    (!filter.to || filter.to >= day) &&
    (!filter.kind || filter.kind === activityKind(item))
  );
}
