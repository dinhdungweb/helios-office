"use server";

import type { RecordChannel } from "./discussion";
import { isRecordChannel, sendDiscussion } from "./discussion-api";

export async function editRecordComment(channel: RecordChannel, recordId: string, id: string, updatedAt: string,
  removeFileIds: string[], html?: string, uploads?: FormData) {
  if (!isRecordChannel(channel)) return { ok: false as const, error: "Loại thảo luận không hợp lệ." };
  return sendDiscussion(channel, id, "", html, uploads, { type: "edit", recordId, updatedAt, removeFileIds });
}

export async function deleteRecordComment(channel: RecordChannel, recordId: string, id: string, updatedAt: string) {
  if (!isRecordChannel(channel)) return { ok: false as const, error: "Loại thảo luận không hợp lệ." };
  return sendDiscussion(channel, id, "", undefined, undefined, { type: "delete", recordId, updatedAt });
}
