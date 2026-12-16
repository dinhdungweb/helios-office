"use server";
import { listAttendanceTemplates } from "./attendance-template-actions";

export async function loadBoardOptions(page: number) {
  if (!Number.isSafeInteger(page) || page < 1) throw new Error("Trang không hợp lệ.");
  const result = await listAttendanceTemplates("active", "", page);
  if (!result.ok) throw new Error(result.error);
  return {
    items: result.data.items.map(({ id, name }) => ({ id, name })),
    pageCount: result.data.pageCount,
  };
}
