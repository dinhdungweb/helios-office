import type { Prisma } from "@prisma/client";

export const COMMENT_SETTINGS_KEY = "comment-edit-limit";
export const DEFAULT_COMMENT_EDIT_HOURS = 24;

// A personal preference must never grant permission to change an old comment.
export async function readCommentSettings(db: Prisma.TransactionClient) {
  const setting = await db.adminSetting.findUnique({
    where: { key: COMMENT_SETTINGS_KEY }, select: { payload: true }
  });
  const value = setting?.payload;
  const hours = value && typeof value === "object" && !Array.isArray(value) ? value.commentEditLimitHours : null;
  return { commentEditLimitHours: typeof hours === "number" && Number.isInteger(hours) && hours >= 0 && hours <= 2147483647
    ? hours : DEFAULT_COMMENT_EDIT_HOURS };
}

export function commentDeadline(createdAt: Date, hours: number) {
  return hours === 0 ? null : new Date(createdAt.getTime() + hours * 3600000);
}
