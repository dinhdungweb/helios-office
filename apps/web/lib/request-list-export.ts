"use server";

import { getRequestAccess, getRequestList } from "@/lib/request-api";
import type { RequestBox } from "@/lib/request-format";
import { cleanRequestFilters, type RequestParams } from "@/lib/request-workspace";

const maximum = 5000;
const batchSize = 200;

export async function loadRequestExport(params: RequestParams) {
  if (!params || typeof params !== "object") return { ok: false as const, error: "Tham số xuất không hợp lệ." };
  const access = await getRequestAccess();
  const allowed: RequestBox[] = ["mine", "to_approve", "processed", "following"];
  if (access.canViewAll) allowed.push("all", "department");
  const box = allowed.find((value) => value === params.box);
  if (!box) return { ok: false as const, error: "Bạn không có quyền xuất danh sách này." };

  const { sort, ...filters } = cleanRequestFilters(params);
  const query = { ...filters, box, sort: sort.sort, order: sort.order, limit: batchSize, workspace: "rows" as const, includeProgress: true };
  const first = await getRequestList({ ...query, page: 1 });
  if (!first.ok) return first;
  if (first.data.total > maximum) return { ok: false as const, error: "Thu hẹp bộ lọc xuống tối đa 5.000 đơn để xuất danh sách." };
  const rows = new Map(first.data.items.map((row) => [row.id, row]));
  for (let page = 2; page <= first.data.pageCount; page++) {
    const next = await getRequestList({ ...query, page });
    if (!next.ok) return next;
    if (next.data.total !== first.data.total) return { ok: false as const, error: "Danh sách đã thay đổi. Vui lòng xuất lại." };
    for (const row of next.data.items) rows.set(row.id, row);
  }
  if (rows.size !== first.data.total) return { ok: false as const, error: "Danh sách đã thay đổi. Vui lòng xuất lại." };
  return { ok: true as const, rows: [...rows.values()] };
}
