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
